// WS-ANALYTICS: the phone's side of the funnel: journey notes become
// collector events (props picked, never passed through), each at most once
// per user, the outbox waits for a user and sends in batches of 50, and
// day-2 / day-7 returns follow the account's creation date.
import { describe, expect, it, vi } from 'vitest'
import { createCollector, fetchPost, type CollectorDeps, type PostResult } from '../src/analytics/collect.ts'
import { accountDay, cleanNote, entryFor, FUNNEL_STEPS, type CollectedEvent } from '../src/analytics/events.ts'
import { fromJourney, recordReturns, stampEntry } from '../src/analytics/funnel.ts'

function memStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

function setup(results: PostResult[] = []) {
  const storage = memStorage()
  const posts: { events: Omit<CollectedEvent, 'uid'>[]; token: string }[] = []
  let now = new Date('2026-12-15T18:00:00.000Z')
  const timers: (() => void)[] = []
  const deps: CollectorDeps = {
    storage,
    now: () => now,
    entry: () => 'friend',
    post: async (events, token) => {
      posts.push({ events, token })
      return results.shift() ?? 'ok'
    },
    setTimer: (fn) => void timers.push(fn),
  }
  const c = createCollector(deps)
  return { c, posts, storage, deps, timers, tick: (ms: number) => { now = new Date(now.getTime() + ms) } }
}

describe('collector', () => {
  it('waits for a user, then sends everything as theirs, with their token', async () => {
    const s = setup()
    expect(s.c.record('link_opened', { via: 'link' })).toBe(true)
    expect(s.c.record('character_made')).toBe(true)
    await s.c.flush()
    expect(s.posts).toEqual([])
    expect(s.c.outbox().map((e) => e.uid)).toEqual([undefined, undefined])

    s.c.setUser('anon1', async () => 'tok-anon1')
    await s.c.flush()
    expect(s.posts).toHaveLength(1)
    expect(s.posts[0].token).toBe('tok-anon1')
    expect(s.posts[0].events).toEqual([
      { name: 'link_opened', at: '2026-12-15T18:00:00.000Z', entry: 'friend', props: { via: 'link' } },
      { name: 'character_made', at: '2026-12-15T18:00:00.000Z', entry: 'friend' },
    ])
    expect(s.c.outbox()).toEqual([])
  })

  it('records each name once per user, even across page loads', async () => {
    const s = setup()
    s.c.setUser('u1', async () => 't')
    expect(s.c.record('account')).toBe(true)
    expect(s.c.record('account')).toBe(false)
    await s.c.flush()
    // A new page load reads the same storage.
    const again = createCollector({ ...s.deps })
    again.setUser('u1', async () => 't')
    expect(again.has('account')).toBe(true)
    expect(again.record('account')).toBe(false)
    // Someone else on this phone starts fresh.
    again.setUser('u2', async () => 't')
    expect(again.record('account')).toBe(true)
  })

  it('a signed-out event the new user already sent is dropped, not sent twice', async () => {
    const s = setup()
    s.c.setUser('u1', async () => 't')
    s.c.record('link_opened')
    await s.c.flush()
    s.c.setUser(null)
    s.c.record('link_opened')
    s.c.setUser('u1', async () => 't')
    await s.c.flush()
    expect(s.posts.flatMap((p) => p.events.map((e) => e.name))).toEqual(['link_opened'])
  })

  it('sends at most 50 a batch', async () => {
    const s = setup()
    s.c.setUser('u1', async () => 't')
    await s.c.flush()
    // Only 9 names exist, so fill the outbox the way old page loads could have.
    const many: CollectedEvent[] = Array.from({ length: 120 }, (_, i) => ({ name: FUNNEL_STEPS[i % 8], at: 'x', entry: 'direct', uid: 'u1' }))
    s.storage.setItem('8bit.analytics.outbox.v1', JSON.stringify(many))
    const c2 = createCollector({ ...s.deps })
    c2.setUser('u1', async () => 't')
    await c2.flush()
    expect(s.posts.map((p) => p.events.length)).toEqual([50, 50, 20])
  })

  it('retries later on a server error; drops what the collector refuses', async () => {
    const s = setup(['retry', 'ok', 'rejected'])
    s.c.setUser('u1', async () => 't')
    s.c.record('account')
    await vi.waitFor(() => expect(s.posts).toHaveLength(1))
    expect(s.c.outbox()).toHaveLength(1)
    expect(s.timers).toHaveLength(1)
    s.timers[0]()
    await vi.waitFor(() => expect(s.c.outbox()).toHaveLength(0))
    s.c.record('first_visit')
    await vi.waitFor(() => expect(s.posts).toHaveLength(3))
    await s.c.flush()
    expect(s.c.outbox()).toHaveLength(0)
    expect(s.posts).toHaveLength(3)
  })

  it('fetchPost sends {events} JSON with the bearer token and maps statuses', async () => {
    const calls: [string, RequestInit][] = []
    const status = [200, 400, 429, 500]
    const f = vi.fn(async (url: string, init: RequestInit) => { calls.push([url, init]); return new Response('{}', { status: status.shift() }) })
    const post = fetchPost('/api/analytics', f as unknown as typeof fetch)
    const evs = [{ name: 'account' as const, at: 'x', entry: 'direct' as const }]
    expect(await post(evs, 'tok')).toBe('ok')
    expect(await post(evs, 'tok')).toBe('rejected')
    expect(await post(evs, 'tok')).toBe('retry')
    expect(await post(evs, 'tok')).toBe('retry')
    expect(calls[0][0]).toBe('/api/analytics')
    expect(calls[0][1].headers).toMatchObject({ authorization: 'Bearer tok', 'content-type': 'application/json' })
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ events: evs })
  })
})

describe('journey notes to funnel events', () => {
  it('maps the onboarding notes and picks only known props', () => {
    expect(fromJourney('journey.link_opened', { from: 'bea_x', via: 'qr', signedIn: false })).toEqual({ name: 'link_opened', props: { via: 'qr' } })
    expect(fromJourney('journey.character_made', { role: 'follow', from: 'bea' })).toEqual({ name: 'character_made', props: { role: 'follow' } })
    expect(fromJourney('journey.account', { method: 'email', from: 'bea', via: 'link' })).toEqual({ name: 'account', props: { method: 'email' } })
    expect(fromJourney('journey.first_visit', { owner: 'bea', friend: true })).toEqual({ name: 'first_visit', props: { friend: true } })
    expect(fromJourney('journey.share', { what: 'card', how: 'shared-link' })).toEqual({ name: 'first_share', props: { what: 'card', how: 'shared-link' } })
    expect(fromJourney('journey.share', { what: 'my whole life story', how: 'x@y.z' })).toEqual({ name: 'first_share', props: undefined })
    expect(fromJourney('journey.scan_received', { kind: 'event' })).toEqual({ name: 'first_scan', props: { side: 'received', kind: 'event' } })
    expect(fromJourney('journey.friend_made', { from: 'bea', via: 'qr' })).toEqual({ name: 'first_scan', props: { side: 'received', kind: 'user' } })
    expect(fromJourney('journey.friend_made', { from: 'bea', via: 'link' })).toBeNull()
    for (const n of ['journey.onboard_started', 'journey.card_shown', 'journey.my_code_shown', 'click', 'journey.first_content']) expect(fromJourney(n, {})).toBeNull()
  })
})

describe('entry route, returns and notes', () => {
  it('entry comes from the first path this phone opened', () => {
    expect(entryFor('/u/bea')).toBe('friend')
    expect(entryFor('/e/code/BOPNIGHT')).toBe('poster')
    expect(entryFor('/e/ev_bop')).toBe('poster')
    expect(entryFor('/')).toBe('direct')
    expect(entryFor('/start')).toBe('direct')
    const st = memStorage()
    expect(stampEntry(st, '/e/code/BOPNIGHT')).toEqual({ entry: 'poster', first: true })
    expect(stampEntry(st, '/u/bea')).toEqual({ entry: 'poster', first: false })
  })

  it('day 1 is the day the account was made; day 2 and day 7 returns are recorded once', () => {
    const made = '2026-12-01T12:00:00'
    expect(accountDay(made, new Date('2026-12-01T23:59:00'))).toBe(1)
    expect(accountDay(made, new Date('2026-12-02T00:01:00'))).toBe(2)
    expect(accountDay(made, new Date('2026-12-07T08:00:00'))).toBe(7)
    const s = setup()
    s.c.setUser('u1', async () => 't')
    recordReturns(s.c, made, new Date('2026-12-01T20:00:00'))
    expect(s.c.outbox()).toEqual([])
    recordReturns(s.c, made, new Date('2026-12-03T09:00:00'))
    recordReturns(s.c, made, new Date('2026-12-04T09:00:00'))
    expect(s.c.outbox().map((e) => [e.name, e.props])).toEqual([['day2_return', { day: 3 }]])
    recordReturns(s.c, made, new Date('2026-12-09T09:00:00'))
    recordReturns(s.c, made, new Date('2026-12-10T09:00:00'))
    expect(s.c.outbox().map((e) => e.name)).toEqual(['day2_return', 'day7_return'])
  })

  it('a first open on day 9 records day 2 then day 7, in order', () => {
    const s = setup()
    recordReturns(s.c, '2026-12-01T12:00:00', new Date('2026-12-09T12:00:00'))
    expect(s.c.outbox().map((e) => [e.name, e.props?.day])).toEqual([['day2_return', 9], ['day7_return', 9]])
  })

  it('cleanNote takes out emails and coordinates and caps the length', () => {
    expect(cleanNote('  write me at sam@example.com ok ')).toBe('write me at … ok')
    expect(cleanNote('we dance at 38.9072, -77.0369!')).toBe('we dance at …!')
    expect(cleanNote('a'.repeat(300))).toHaveLength(280)
  })
})
