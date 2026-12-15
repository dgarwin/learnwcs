// Gate 2 (Training), WS-TRAIN: SM-2 property tests over 10,000 random
// histories, rated at random times (early, on time and late), and the due
// queue on a fake clock. Tests only: sm2.ts is unchanged.
import { describe, expect, it } from 'vitest'
import { sm2 } from '../src/index.ts'
import type { DrillStateDoc, Rating } from '../src/index.ts'

const DAY = 86_400_000
const RATINGS: Rating[] = ['hard', 'right', 'easy']

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let x = seed
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

interface History {
  state: DrillStateDoc
  /** When the last rating happened. */
  at: number
}

/** 10,000 histories of 0–40 ratings, each rated somewhere between a day early and 30 days late. */
function histories(seed: number) {
  const r = rng(seed)
  const out: History[] = []
  const lapses: { before: DrillStateDoc; after: DrillStateDoc; at: number }[] = []
  for (let h = 0; h < 10_000; h++) {
    let at = Date.parse('2026-01-01T00:00:00Z') + Math.floor(r() * 365) * DAY
    let state = sm2.newDrillState(new Date(at))
    const n = Math.floor(r() * 41)
    for (let i = 0; i < n; i++) {
      at = Math.max(at, Date.parse(state.due) + Math.floor((r() * 31 - 1) * DAY))
      const rating = RATINGS[Math.floor(r() * 3)]
      const next = sm2.rate(state, rating, new Date(at))
      if (rating === 'hard') lapses.push({ before: state, after: next, at })
      state = next
    }
    out.push({ state, at })
  }
  return { out, lapses }
}

describe('SM-2 over 10,000 random histories (Gate 2)', () => {
  const { out, lapses } = histories(20261214)

  it('intervals order Easy ≥ Just right ≥ Hard for the same history', () => {
    for (const { state, at } of out) {
      const now = new Date(at + DAY)
      const [hard, right, easy] = RATINGS.map((x) => sm2.rate(state, x, now))
      expect(easy.intervalDays).toBeGreaterThanOrEqual(right.intervalDays)
      expect(right.intervalDays).toBeGreaterThanOrEqual(hard.intervalDays)
      expect(Date.parse(easy.due)).toBeGreaterThanOrEqual(Date.parse(right.due))
      expect(Date.parse(right.due)).toBeGreaterThanOrEqual(Date.parse(hard.due))
    }
  })

  it('ease never drops below 1.3, whatever the history', () => {
    for (const { state } of out) {
      expect(state.ease).toBeGreaterThanOrEqual(sm2.MIN_EASE)
      expect(sm2.MIN_EASE).toBe(1.3)
    }
    // Hard, again and again, from the starting ease: it bottoms out at 1.3.
    let s = sm2.newDrillState(new Date(0))
    for (let i = 0; i < 50; i++) s = sm2.rate(s, 'hard', new Date(i * DAY))
    expect(s.ease).toBe(1.3)
  })

  it('"Hard" never schedules beyond 1 day after a lapse', () => {
    expect(lapses.length).toBeGreaterThan(10_000)
    for (const { after, at } of lapses) {
      expect(after.intervalDays).toBeLessThanOrEqual(1)
      expect(after.reps).toBe(0)
      expect(Date.parse(after.due) - at).toBeLessThanOrEqual(DAY)
    }
    // And for every final state too, rated hard right now.
    for (const { state, at } of out) {
      const next = sm2.rate(state, 'hard', new Date(at))
      expect(Date.parse(next.due) - at).toBeLessThanOrEqual(DAY)
    }
  })

  it('every state it produces is a valid drill document', () => {
    for (const { state } of out.slice(0, 2000)) {
      expect(state.intervalDays).toBeGreaterThanOrEqual(0)
      expect(state.intervalDays).toBeLessThanOrEqual(sm2.MAX_INTERVAL_DAYS)
      expect(Number.isInteger(state.reps)).toBe(true)
      expect(Number.isNaN(Date.parse(state.due))).toBe(false)
    }
  })
})

describe('the due queue on a fake clock (Gate 2)', () => {
  const st = (due: number): DrillStateDoc => ({ ease: 2.5, intervalDays: 3, reps: 2, due: new Date(due).toISOString(), lastRating: 'right' })

  it('is ordered by due date and trimmed to the time budget, for 2,000 random libraries', () => {
    const r = rng(7)
    for (let k = 0; k < 2000; k++) {
      const now = Date.parse('2026-12-14T18:00:00Z') + Math.floor(r() * 1000) * 3600_000
      const n = 1 + Math.floor(r() * 25)
      const drills = Array.from({ length: n }, (_, i) => ({
        itemId: `d${i}`,
        state: r() < 0.2 ? undefined : st(now + Math.floor((r() * 20 - 10) * DAY)),
        durationSec: r() < 0.2 ? undefined : 30 + Math.floor(r() * 300),
      }))
      const budget = (1 + Math.floor(r() * 20)) * 60
      const q = sm2.dueQueue(drills, budget, new Date(now))
      const dueAt = (d: (typeof drills)[number]) => (d.state ? Date.parse(d.state.due) : now)
      const len = (d: (typeof drills)[number]) => d.durationSec ?? sm2.DEFAULT_DRILL_SEC

      expect(q.length).toBeGreaterThanOrEqual(1)
      for (let i = 1; i < q.length; i++) expect(dueAt(q[i])).toBeGreaterThanOrEqual(dueAt(q[i - 1]))
      // The soonest-due drill is always first.
      expect(dueAt(q[0])).toBe(Math.min(...drills.map(dueAt)))
      // Within the budget (a single drill longer than the budget is still offered).
      const used = q.reduce((s, d) => s + len(d), 0)
      if (q.length > 1) expect(used).toBeLessThanOrEqual(budget)
      // Trimmed, not truncated: anything left out would not have fitted.
      const chosen = new Set(q.map((d) => d.itemId))
      for (const d of drills) if (!chosen.has(d.itemId)) expect(used + len(d)).toBeGreaterThan(budget)
    }
  })

  it('a 1-minute budget gives at least one drill, even when every drill is longer', () => {
    const now = new Date('2026-12-14T18:00:00Z')
    const long = [{ itemId: 'a', durationSec: 300, state: st(now.getTime() + DAY) }, { itemId: 'b', durationSec: 600 }]
    expect(sm2.dueQueue(long, 60, now).map((d) => d.itemId)).toEqual(['b'])
    expect(sm2.dueQueue(long.slice(0, 1), 60, now)).toHaveLength(1)
  })

  it('moving the clock moves the queue: a drill rated Easy goes behind one rated Hard', () => {
    let now = new Date('2026-12-14T18:00:00Z')
    let a = sm2.newDrillState(now)
    let b = sm2.newDrillState(now)
    a = sm2.rate(a, 'easy', now)
    b = sm2.rate(b, 'hard', now)
    now = new Date(now.getTime() + 2 * DAY)
    const q = sm2.dueQueue([{ itemId: 'a', state: a }, { itemId: 'b', state: b }], 600, now)
    expect(q.map((d) => d.itemId)).toEqual(['b', 'a'])
  })
})
