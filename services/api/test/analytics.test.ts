// WS-ANALYTICS: POST /analytics without the emulator (memory sink and
// ledger): auth, the allowlist, batch size, privacy, once per user, and the
// BigQuery sink's insert shape.
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import type { TokenVerifier } from '../src/deps.ts'
import { AnalyticsEvent, BATCH_MAX, ENTRIES, EVENT_NAMES, FEEDBACK_CHOICES, FUNNEL_STEPS, NOTE_MAX } from '../src/routes/analyticsEvents.ts'
import { activitySink, bigQuerySink, defaultAnalyticsDeps, memoryFirsts, memorySink, type EventSink } from '../src/routes/analyticsSink.ts'
import { ACTIVITY_BATCH_MAX, ACTIVITY_NAMES, SCREENS, type ActivityRow } from '../src/routes/activityEvents.ts'
import * as webActivity from '../../../apps/web/src/analytics/activityNames.ts'
import * as web from '../../../apps/web/src/analytics/events.ts'

const fakeAuth: TokenVerifier = {
  async verifyIdToken(token) {
    if (token.startsWith('good-')) return { uid: token.slice(5) }
    throw new Error('bad token')
  },
}
const NOW = new Date('2026-12-15T20:00:00.000Z')
const AT = '2026-12-15T19:59:00.000Z'

function setup(opts: { sink?: EventSink; capacity?: number } = {}) {
  const sink = memorySink()
  const firsts = memoryFirsts()
  const app = createApp({
    version: 'test', auth: fakeAuth, log: () => {}, now: () => NOW,
    rateLimit: { capacity: opts.capacity ?? 100, refillPerSec: 0.001 },
    analytics: { sink: opts.sink ?? sink, firsts },
  })
  const post = (body: unknown, token: string | null = 'good-u1', path = '/analytics') =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  return { app, sink, post }
}
const ev = (name: string, props?: unknown, extra: Record<string, unknown> = {}) => ({ name, at: AT, entry: 'friend', ...(props ? { props } : {}), ...extra })

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status)
  const body = await res.json()
  expect(ApiError.safeParse(body).success, JSON.stringify(body)).toBe(true)
  expect((body as ApiError).error.code).toBe(code)
}

describe('POST /analytics', () => {
  it('needs a Firebase ID token (anonymous users have one too)', async () => {
    const { post } = setup()
    await expectError(await post({ events: [ev('account')] }, null), 401, 'unauthenticated')
    await expectError(await post({ events: [ev('account')] }, 'garbage'), 401, 'unauthenticated')
  })

  it('writes each event with the uid from the token, the entry and the props as JSON; /api/analytics works too', async () => {
    const { sink, post } = setup()
    const res = await post({ events: [ev('link_opened', { via: 'qr' }), ev('character_made', { role: 'follow' })] }, 'good-anon1', '/api/analytics')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, accepted: 2, duplicates: 0 })
    expect(sink.rows).toEqual([
      { uid: 'anon1', name: 'link_opened', ts: AT, received_at: NOW.toISOString(), entry: 'friend', props: '{"via":"qr"}' },
      { uid: 'anon1', name: 'character_made', ts: AT, received_at: NOW.toISOString(), entry: 'friend', props: '{"role":"follow"}' },
    ])
  })

  it('takes every allowlisted event', async () => {
    const { sink, post } = setup()
    const all = [
      ev('link_opened'), ev('character_made'), ev('account', { method: 'email' }), ev('first_visit', { friend: true }),
      ev('first_share', { what: 'card', how: 'shared-link' }), ev('first_scan', { side: 'given', kind: 'user' }),
      ev('day2_return', { day: 2 }), ev('day7_return', { day: 9 }),
      ev('feedback', { choice: 'pretty_good', note: 'The drills feel nice and short.', sessions: 3 }),
    ]
    const res = await post({ events: all })
    expect(res.status).toBe(200)
    expect(sink.rows.map((r) => r.name)).toEqual([...EVENT_NAMES])
  })

  it('sends each event at most once per user: repeats in a batch and in later batches are dropped', async () => {
    const { sink, post } = setup()
    expect(await (await post({ events: [ev('account'), ev('account')] })).json()).toEqual({ ok: true, accepted: 1, duplicates: 1 })
    expect(await (await post({ events: [ev('account'), ev('first_visit')] })).json()).toEqual({ ok: true, accepted: 1, duplicates: 1 })
    // Another user is counted on their own.
    expect(await (await post({ events: [ev('account')] }, 'good-u2')).json()).toEqual({ ok: true, accepted: 1, duplicates: 0 })
    expect(sink.rows.map((r) => `${r.uid}:${r.name}`)).toEqual(['u1:account', 'u1:first_visit', 'u2:account'])
  })

  it('rejects unknown event names', async () => {
    const { sink, post } = setup()
    await expectError(await post({ events: [ev('page.view')] }), 400, 'bad_request')
    await expectError(await post({ events: [ev('account'), ev('journey.share')] }), 400, 'bad_request')
    await expectError(await post({ events: [ev('click', { target: 'button:Next' })] }), 400, 'bad_request')
    expect(sink.rows).toEqual([])
  })

  it(`rejects empty and oversized batches (more than ${BATCH_MAX})`, async () => {
    const { post } = setup()
    await expectError(await post({ events: [] }), 400, 'bad_request')
    const many = Array.from({ length: BATCH_MAX + 1 }, () => ev('account'))
    await expectError(await post({ events: many }), 400, 'bad_request')
    expect((await post({ events: many.slice(0, BATCH_MAX) })).status).toBe(200)
    await expectError(await post([ev('account')]), 400, 'bad_request')
    await expectError(await post('not json'), 400, 'bad_request')
  })

  it('rejects coordinates, emails and anything outside each event’s props', async () => {
    const { sink, post } = setup()
    const bad = [
      ev('link_opened', { lat: 38.9072, lng: -77.0369 }),
      ev('first_visit', { location: '38.9072, -77.0369' }),
      ev('account', { email: 'sam@example.com' }),
      ev('account', { method: 'sam@example.com' }),
      ev('first_share', { how: 'sam@example.com' }),
      ev('first_share', { what: 'a long free text sentence' }),
      ev('feedback', { choice: 'loving_it', note: 'write me at sam@example.com' }),
      ev('feedback', { choice: 'loving_it', note: 'I dance at 38.9072, -77.0369 most weeks' }),
      ev('feedback', { choice: 'loving_it', note: 'x'.repeat(NOTE_MAX + 1) }),
      ev('feedback', { choice: 'meh' }),
      ev('first_scan', { side: 'received', geo: { lat: 1, lng: 2 } }),
      ev('account', undefined, { uid: 'someone-else' }),
      ev('account', undefined, { email: 'sam@example.com' }),
      ev('account', undefined, { entry: 'billboard' }),
      ev('account', undefined, { at: 'yesterday' }),
    ]
    for (const b of bad) await expectError(await post({ events: [b] }), 400, 'bad_request')
    expect(sink.rows).toEqual([])
    // A 280-character note is fine.
    expect((await post({ events: [ev('feedback', { choice: 'loving_it', note: 'y'.repeat(NOTE_MAX) })] })).status).toBe(200)
  })

  it('is rate-limited like the other routes', async () => {
    const { post } = setup({ capacity: 2 })
    expect((await post({ events: [ev('account')] })).status).toBe(200)
    expect((await post({ events: [ev('account')] })).status).toBe(200)
    await expectError(await post({ events: [ev('account')] }), 429, 'rate_limited')
  })

  it('if the sink fails, the claim is undone so the retry goes through', async () => {
    const real = memorySink()
    let fail = true
    const flaky: EventSink = { kind: 'flaky', insert: async (rows) => { if (fail) throw new Error('bq down'); await real.insert(rows) } }
    const { post } = setup({ sink: flaky })
    await expectError(await post({ events: [ev('account')] }), 500, 'internal')
    fail = false
    expect(await (await post({ events: [ev('account')] })).json()).toEqual({ ok: true, accepted: 1, duplicates: 0 })
    expect(real.rows.map((r) => r.name)).toEqual(['account'])
  })
})

describe('analytics sinks', () => {
  it('BigQuery: insertAll of raw rows, insertId uid:name, table opened once', async () => {
    const insert = vi.fn(async () => ({}))
    const tableFor = vi.fn(async () => ({ insert }))
    const sink = bigQuerySink({ tableFor })
    const row = { uid: 'u1', name: 'account' as const, ts: AT, received_at: AT, entry: 'direct' as const, props: '{}' }
    await sink.insert([row])
    await sink.insert([])
    await sink.insert([{ ...row, name: 'first_visit' }])
    expect(tableFor).toHaveBeenCalledTimes(1)
    expect(insert).toHaveBeenCalledTimes(2)
    expect(insert.mock.calls[0]).toEqual([[{ insertId: 'u1:account', json: row }], { raw: true }])
  })

  it('defaults: memory with the emulator or ANALYTICS_SINK=memory, BigQuery otherwise', () => {
    const db = () => { throw new Error('not used') }
    expect(defaultAnalyticsDeps(db, { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }).sink.kind).toBe('memory')
    expect(defaultAnalyticsDeps(db, { ANALYTICS_SINK: 'memory' }).sink.kind).toBe('memory')
    expect(defaultAnalyticsDeps(db, {}).sink.kind).toBe('bigquery')
    expect(defaultAnalyticsDeps(db, { FIRESTORE_EMULATOR_HOST: 'x', ANALYTICS_SINK: 'bigquery' }).sink.kind).toBe('bigquery')
  })
})

describe('the web app and the collector agree', () => {
  it('same event names, steps, entries and choices', () => {
    expect([...web.FUNNEL_STEPS]).toEqual([...FUNNEL_STEPS])
    expect([...web.EVENT_NAMES]).toEqual([...EVENT_NAMES])
    expect([...web.ENTRIES]).toEqual([...ENTRIES])
    expect([...web.FEEDBACK_CHOICES]).toEqual([...FEEDBACK_CHOICES])
    expect(web.NOTE_MAX).toBe(NOTE_MAX)
    expect(web.BATCH_MAX).toBe(BATCH_MAX)
  })
  it('a note cleaned by the app is always accepted', () => {
    const notes = ['mail me: sam@example.com please', 'near 38.9072, -77.0369 :)', 'z'.repeat(400), '  plain  ']
    for (const n of notes) {
      const r = AnalyticsEvent.safeParse({ name: 'feedback', at: AT, entry: 'direct', props: { choice: 'loving_it', note: web.cleanNote(n) } })
      expect(r.success, n).toBe(true)
    }
  })
})

describe('POST /analytics/activity', () => {
  const act = (name: string, props: unknown, extra: Record<string, unknown> = {}) => ({ name, at: AT, session: 'abcd1234', props, ...extra })
  function setupActivity(capacity = 100) {
    const activity = memorySink<ActivityRow>()
    const app = createApp({
      version: 'test', auth: fakeAuth, log: () => {}, now: () => NOW,
      rateLimit: { capacity, refillPerSec: 0.001 },
      analytics: { sink: memorySink(), firsts: memoryFirsts(), activity },
    })
    const post = (body: unknown, token: string | null = 'good-u1', path = '/analytics/activity') =>
      app.request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      })
    return { activity, post }
  }

  it('needs a Firebase ID token', async () => {
    const { post } = setupActivity()
    await expectError(await post({ events: [act('app_open', { installed: true, signedIn: true })] }, null), 401, 'unauthenticated')
  })

  it('writes every event, repeats too, with the uid from the token; /api/analytics/activity works too', async () => {
    const { activity, post } = setupActivity()
    const e = act('session_done', { kind: 'circuit', seconds: 600, drills: 3 })
    const res = await post({ events: [e, e, act('drill_rated', { drill: 'it_rio_anchor', rating: 'hard' })] }, 'good-ana', '/api/analytics/activity')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, accepted: 3 })
    expect(activity.rows[0]).toEqual({ uid: 'ana', name: 'session_done', session: 'abcd1234', ts: AT, received_at: NOW.toISOString(), props: '{"kind":"circuit","seconds":600,"drills":3}' })
    expect(activity.rows.map((r) => r.name)).toEqual(['session_done', 'session_done', 'drill_rated'])
  })

  it('takes only the allowlist: no unknown names, props, free text or path-like screens', async () => {
    const { activity, post } = setupActivity()
    for (const bad of [
      act('clicked', {}),
      act('screen', { screen: '/s/u_maya' }),
      act('screen', { screen: 'train', path: '/train' }),
      act('drill_rated', { drill: 'it 1', rating: 'hard' }),
      act('drill_rated', { drill: 'it_1', rating: 'meh' }),
      act('share', { what: 'studio', text: 'hi' }),
      act('app_open', { installed: true, signedIn: true }, { uid: 'someone_else' }),
      act('app_open', { installed: true, signedIn: true }, { session: 'Has Spaces' }),
    ]) {
      await expectError(await post({ events: [bad] }), 400, 'bad_request')
    }
    await expectError(await post({ events: [] }), 400, 'bad_request')
    await expectError(await post({ events: Array.from({ length: ACTIVITY_BATCH_MAX + 1 }, () => act('screen', { screen: 'train' })) }), 400, 'bad_request')
    expect(activity.rows).toEqual([])
  })

  it('the web app sends the same names', () => {
    expect([...webActivity.ACTIVITY_NAMES]).toEqual([...ACTIVITY_NAMES])
    expect([...webActivity.SCREENS]).toEqual([...SCREENS])
  })

  it('the BigQuery sink de-duplicates a re-sent batch by uid, session, time and name', async () => {
    const insert = vi.fn(async () => {})
    const sink = activitySink({ tableFor: async () => ({ insert }) })
    await sink.insert([{ uid: 'u1', name: 'screen', session: 'abcd1234', ts: AT, received_at: NOW.toISOString(), props: '{"screen":"train"}' }])
    expect(insert).toHaveBeenCalledWith([{ insertId: `u1:abcd1234:${AT}:screen`, json: expect.objectContaining({ name: 'screen' }) }], { raw: true })
  })
})
