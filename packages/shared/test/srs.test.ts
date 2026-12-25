import { describe, expect, it } from 'vitest'
import { HISTORY_MAX, MIN_EASE, START_EASE, addRating, next, replay, urgency, withRating } from '../src/srs.ts'

const at = (d: number) => new Date(Date.UTC(2026, 11, d, 19)).toISOString()

describe('spaced practice', () => {
  it('first ratings: Hard is tomorrow, Just right tomorrow, Easy in 3 days', () => {
    expect(next(null, { rating: 'hard', at: at(1) }).interval).toBe(1)
    expect(next(null, { rating: 'right', at: at(1) }).interval).toBe(1)
    expect(next(null, { rating: 'easy', at: at(1) }).interval).toBe(3)
    expect(next(null, { rating: 'easy', at: at(1) }).due).toBe(at(4))
  })

  it('Just right grows by the ease; Easy grows faster and raises it; Hard slows it', () => {
    const s = replay([{ rating: 'right', at: at(1) }, { rating: 'right', at: at(2) }, { rating: 'right', at: at(5) }])!
    expect(s.interval).toBe(3 * START_EASE)
    expect(s.ease).toBe(START_EASE)
    const e = replay([{ rating: 'easy', at: at(1) }, { rating: 'easy', at: at(4) }, { rating: 'easy', at: at(10) }])!
    expect(e.interval).toBeGreaterThan(s.interval)
    expect(e.ease).toBeGreaterThan(START_EASE)
    const h = replay([{ rating: 'right', at: at(1) }, { rating: 'right', at: at(2) }, { rating: 'hard', at: at(5) }])!
    expect(h.interval).toBeCloseTo(3.6)
    expect(h.ease).toBeLessThan(START_EASE)
  })

  it('ease never drops below its floor', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ rating: 'hard' as const, at: at(i + 1) }))
    expect(replay(many)!.ease).toBe(MIN_EASE)
  })

  it('one rating per session: rating the same session again replaces it', () => {
    const h = addRating([{ rating: 'hard', at: at(1) }], { rating: 'easy', at: at(1) })
    expect(h).toEqual([{ rating: 'easy', at: at(1) }])
  })

  it('keeps the newest ratings, oldest first', () => {
    let h: ReturnType<typeof addRating> = []
    for (let i = 0; i < HISTORY_MAX + 5; i++) h = addRating(h, { rating: 'right', at: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString() })
    expect(h).toHaveLength(HISTORY_MAX)
    expect(h[0].at < h[h.length - 1].at).toBe(true)
  })

  it('a rating saved before the history existed starts it', () => {
    const d = withRating({ rating: 'hard', at: at(1) }, { rating: 'right', at: at(3) })
    expect(d.history).toEqual([{ rating: 'hard', at: at(1) }, { rating: 'right', at: at(3) }])
    expect(d.reps).toBe(2)
    expect(d.rating).toBe('right')
  })

  it('rating an older session keeps the newer one on top', () => {
    const d = withRating(withRating(null, { rating: 'easy', at: at(5) }), { rating: 'hard', at: at(2) })
    expect(d.rating).toBe('easy')
    expect(d.at).toBe(at(5))
  })

  it('urgency: negative before due, 0 on the day, 1 a whole interval late', () => {
    const s = { interval: 2, due: at(10) }
    expect(urgency(s, new Date(at(9)))).toBeLessThan(0)
    expect(urgency(s, new Date(at(10)))).toBe(0)
    expect(urgency(s, new Date(at(12)))).toBe(1)
  })
})
