import { describe, expect, it } from 'vitest'
import { feelLine, trainedByTag } from '../src/features/ranks/trained.ts'

describe('trainedByTag', () => {
  const tags: Record<string, string[]> = { a: ['Timing', 'anchor'], b: ['frame', '#timing'], c: ['anchor'] }
  const s = (startedAt: string, items: string[]) => ({ startedAt, tz: 'UTC', items })
  it('counts each drill under each of its special tags, with its feel from that session', () => {
    const rows = trainedByTag(
      [s('2026-12-10T10:00:00.000Z', ['a', 'b', 'c', 'gone']), s('2026-12-12T10:00:00.000Z', ['a']), s('2026-11-01T10:00:00.000Z', ['a'])],
      (id) => tags[id],
      { a: { rating: 'easy', at: '2026-12-12T10:00:00.000Z', history: [{ rating: 'hard', at: '2026-12-10T10:00:00.000Z' }] } },
      '2026-12-14',
    )
    const by = Object.fromEntries(rows.map((r) => [r.tag, r]))
    expect(by.timing).toMatchObject({ total: 3, hard: 1, easy: 1, none: 1 })
    expect(by.frame).toMatchObject({ total: 1, none: 1 })
    expect(by.other).toMatchObject({ total: 1, none: 1 })
    expect(by.locomotion.total).toBe(0)
    expect(feelLine(by.timing)).toBe('1 easy · 1 hard · 1 not rated')
  })
  it('no Other row when everything had a special tag', () => {
    expect(trainedByTag([], () => [], {}, '2026-12-14').map((r) => r.tag)).toEqual(['frame', 'locomotion', 'timing', 'musicality', 'style'])
  })
})
