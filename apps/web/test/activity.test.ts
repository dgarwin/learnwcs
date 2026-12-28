// Activity analytics on the phone: batched, capped, screens by name only.
import { describe, expect, it, vi } from 'vitest'
import { BATCH_MAX, createActivity, DAILY_CAP, screenOf, shareWhat, type ActivityEvent } from '../src/analytics/activity.ts'

function memory() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

function setup() {
  const sent: ActivityEvent[][] = []
  const timers: (() => void)[] = []
  let result: 'ok' | 'retry' | 'rejected' = 'ok'
  const now = { t: new Date('2026-12-15T20:00:00.000Z') }
  const a = createActivity({
    post: vi.fn(async (events: ActivityEvent[]) => {
      if (result === 'ok') sent.push(events)
      return result
    }),
    now: () => now.t,
    storage: memory(),
    setTimer: (fn) => timers.push(fn),
    session: 'testsess1',
  })
  return { a, sent, timers, now, fail: (r: typeof result) => { result = r } }
}

describe('activity', () => {
  it('waits for a signed-in user, then sends in one batch on the timer', async () => {
    const { a, sent, timers } = setup()
    a.track('app_open', { installed: false, signedIn: true })
    a.track('screen', { screen: 'train' })
    expect(timers).toHaveLength(0) // nobody to send as yet
    a.setUser('u1', async () => 'tok')
    await a.flush()
    expect(sent).toHaveLength(1)
    expect(sent[0].map((e) => [e.name, e.session])).toEqual([['app_open', 'testsess1'], ['screen', 'testsess1']])
    a.track('drill_rated', { drill: 'it_1', rating: 'hard' })
    expect(timers).toHaveLength(1)
    timers[0]()
    await a.flush()
    expect(sent).toHaveLength(2)
  })

  it('sends at most 50 a batch', async () => {
    const { a, sent } = setup()
    a.setUser('u1', async () => 'tok')
    await a.flush()
    for (let i = 0; i < BATCH_MAX + 10; i++) a.track('practice_start', { drills: i, circuits: 0, seconds: 60 })
    await a.flush()
    expect(sent.map((b) => b.length)).toEqual([BATCH_MAX, 10])
  })

  it('the same screen twice in a row counts once', async () => {
    const { a } = setup()
    for (const s of ['train', 'train', 'library', 'train']) a.track('screen', { screen: s })
    expect(a.queue().map((e) => e.props.screen)).toEqual(['train', 'library', 'train'])
  })

  it('stops at the daily cap, and starts again the next day', () => {
    const { a, now } = setup()
    for (let i = 0; i < DAILY_CAP + 20; i++) a.track('practice_start', { drills: 1, circuits: 0, seconds: 60 })
    expect(a.queue().length).toBeLessThanOrEqual(200) // the queue keeps the newest 200
    const before = a.queue().length
    a.track('practice_start', { drills: 1, circuits: 0, seconds: 60 })
    expect(a.queue().length).toBe(before)
    now.t = new Date('2026-12-16T20:00:00.000Z')
    a.track('practice_start', { drills: 2, circuits: 0, seconds: 60 })
    expect(a.queue().at(-1)?.props.drills).toBe(2)
  })

  it('a failed send is kept and retried; a refused one is dropped; signing out drops the queue', async () => {
    const { a, sent, fail } = setup()
    a.track('screen', { screen: 'train' })
    fail('retry')
    a.setUser('u1', async () => 'tok')
    await a.flush()
    expect(a.queue()).toHaveLength(1)
    fail('rejected')
    await a.flush()
    expect(a.queue()).toHaveLength(0)
    fail('ok')
    a.track('screen', { screen: 'library' })
    a.setUser(null)
    expect(a.queue()).toHaveLength(0)
    expect(sent).toHaveLength(0)
  })

  it('screens are fixed names, never paths with ids', () => {
    expect(screenOf('/')).toBe('train')
    expect(screenOf('/train/practice')).toBe('practice')
    expect(screenOf('/c/it_secret')).toBe('drill')
    expect(screenOf('/circuits/ci_1')).toBe('circuit')
    expect(screenOf('/s/u_maya')).toBe('studio')
    expect(screenOf('/e/ev_bop')).toBe('event')
    expect(screenOf('/friends/search')).toBe('friends_search')
    expect(screenOf('/whatever/else')).toBe('other')
  })

  it('a shared link is named by its kind', () => {
    expect(shareWhat('https://trainwcs.com/u/maya')).toBe('studio')
    expect(shareWhat('https://trainwcs.com/c/it_1')).toBe('drill')
    expect(shareWhat('/e/ev_bop')).toBe('event')
    expect(shareWhat('https://trainwcs.com/')).toBe('other')
  })
})
