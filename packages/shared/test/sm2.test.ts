import { describe, expect, it } from 'vitest'
import { sm2 } from '../src/index.ts'
import type { DrillStateDoc, Rating } from '../src/index.ts'

// A small deterministic PRNG so failures reproduce.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let x = seed
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
const RATINGS: Rating[] = ['hard', 'right', 'easy']
const now = new Date('2026-12-14T18:00:00Z')

describe('sm2 properties over 10,000 random histories', () => {
  const r = rng(42)
  const histories: DrillStateDoc[] = []
  for (let h = 0; h < 10_000; h++) {
    let s = sm2.newDrillState(now)
    const n = Math.floor(r() * 20)
    for (let i = 0; i < n; i++) s = sm2.rate(s, RATINGS[Math.floor(r() * 3)], new Date(Date.parse(s.due)))
    histories.push(s)
  }

  it('Easy >= Just right >= Hard for the same history', () => {
    for (const s of histories) {
      const [hard, right, easy] = RATINGS.map((x) => sm2.rate(s, x, now).intervalDays)
      expect(easy).toBeGreaterThanOrEqual(right)
      expect(right).toBeGreaterThanOrEqual(hard)
    }
  })
  it('ease never drops below 1.3', () => {
    for (const s of histories) {
      expect(s.ease).toBeGreaterThanOrEqual(1.3)
      for (const x of RATINGS) expect(sm2.rate(s, x, now).ease).toBeGreaterThanOrEqual(1.3)
    }
  })
  it('Hard never schedules beyond 1 day', () => {
    for (const s of histories) {
      const n = sm2.rate(s, 'hard', now)
      expect(n.intervalDays).toBeLessThanOrEqual(1)
      expect(Date.parse(n.due) - now.getTime()).toBeLessThanOrEqual(86_400_000)
    }
  })
})

describe('due queue', () => {
  const st = (due: string): DrillStateDoc => ({ ease: 2.5, intervalDays: 1, reps: 1, due, lastRating: 'right' })
  const drills = [
    { itemId: 'c', state: st('2026-12-16T00:00:00Z'), durationSec: 60 },
    { itemId: 'a', state: st('2026-12-10T00:00:00Z'), durationSec: 120 },
    { itemId: 'b', state: st('2026-12-12T00:00:00Z'), durationSec: 60 },
    { itemId: 'new', durationSec: 60 },
  ]
  it('orders by due date and trims to the budget', () => {
    expect(sm2.dueQueue(drills, 240, now).map((d) => d.itemId)).toEqual(['a', 'b', 'new'])
  })
  it('a 1-minute budget still gives at least one drill', () => {
    expect(sm2.dueQueue(drills, 60, now).length).toBeGreaterThanOrEqual(1)
    expect(sm2.dueQueue(drills, 1, now).length).toBe(1)
  })
  it('an empty list stays empty', () => {
    expect(sm2.dueQueue([], 600, now)).toEqual([])
  })
})
