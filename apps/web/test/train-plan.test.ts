// WS-TRAIN pure helpers: plans, lengths, rating hints, the 7-day summary, the
// library filters, and the due queue through the fake DataClient on a fake clock.
import { SEED, scoring, sm2, type ItemDoc, type WithId } from '@8bit/shared'
import { describe, expect, it } from 'vitest'
import type { LibraryEntry } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { allTags, filterLibrary, kindCounts, normTag } from '../src/features/library/filter.ts'
import {
  backIn, circuitPlan, clock, lastSevenDays, lengthLabel, parseBudget, ratingHints, smartPlan, stepSeconds, totalSeconds,
} from '../src/features/training/plan.ts'

const item = (id: string, extra: Partial<ItemDoc> = {}): WithId<ItemDoc> => ({
  id, owner: { kind: 'user', id: 'u_rio' }, type: 'drill', title: id, tags: [], inStudio: true, visibility: 'public',
  createdAt: SEED.now, ...extra,
})

describe('plans', () => {
  it('budgets are 1, 5, 10 or 20 minutes, 1 by default', () => {
    expect(parseBudget('5')).toBe(5)
    expect(parseBudget('20')).toBe(20)
    expect(parseBudget('7')).toBe(1)
    expect(parseBudget(null)).toBe(1)
  })
  it('smart drills never run over the budget, and a 1-minute budget still has a drill', () => {
    const due = [{ item: item('a', { durationSec: 90 }) }, { item: item('b', { durationSec: 60 }) }]
    const one = smartPlan(due, 1)
    expect(one.steps.map((s) => [s.itemId, s.seconds])).toEqual([['a', 60]])
    const five = smartPlan(due, 5)
    expect(five.steps.map((s) => s.seconds)).toEqual([90, 60])
    expect(five.rate).toBe(true)
    expect(five.kind).toBe('smart')
  })
  it('a circuit plays its steps in order at their lengths', () => {
    const c = { ...SEED.circuits.ci_rio_warmup, id: 'ci_rio_warmup' }
    const p = circuitPlan(c)
    expect(p.steps.map((s) => s.itemId)).toEqual(['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar'])
    expect(totalSeconds(p.steps)).toBe(c.totalSec)
    expect(p.rate).toBe(false)
  })
  it('step lengths default to a minute and stay within what a circuit step allows', () => {
    expect(stepSeconds(undefined)).toBe(60)
    expect(stepSeconds({ durationSec: 3 })).toBe(10)
    expect(stepSeconds({ durationSec: 99999 })).toBe(3600)
    expect(stepSeconds({ durationSec: 212 })).toBe(212)
  })
  it('formats time kindly', () => {
    expect(clock(42)).toBe('0:42')
    expect(clock(60)).toBe('1:00')
    expect(clock(-3)).toBe('0:00')
    expect(clock(41.2)).toBe('0:42')
    expect(lengthLabel(60)).toBe('1 min')
    expect(lengthLabel(300)).toBe('5 min')
    expect(lengthLabel(30)).toBe('30 sec')
    expect(lengthLabel(90)).toBe('1:30')
  })
  it('rating hints come from SM-2 for this drill', () => {
    expect(backIn(1)).toBe('Back tomorrow')
    expect(backIn(3)).toBe('Back in 3 days')
    expect(backIn(7)).toBe('Back in a week')
    const now = new Date(SEED.now)
    const fresh = ratingHints(undefined, now)
    expect(fresh).toEqual({ hard: 'Back tomorrow', right: 'Back tomorrow', easy: 'Back in 2 days' })
    const seasoned = ratingHints(SEED.drills['u_me/it_rio_anchor'], now)
    expect(seasoned.hard).toBe('Back tomorrow')
    expect(seasoned.right).toBe(backIn(sm2.rate(SEED.drills['u_me/it_rio_anchor'], 'right', now).intervalDays))
  })
  it('the summary is days and minutes in the last 7 days, nothing else', () => {
    const days = {
      '2026-12-14': { seconds: 420, rawSeconds: 420 },
      '2026-12-13': { seconds: 30, rawSeconds: 30 }, // under a minute still counts as a day
      '2026-12-08': { seconds: 1200, rawSeconds: 1500 },
      '2026-12-07': { seconds: 600, rawSeconds: 600 }, // 8 days ago: outside
    }
    expect(lastSevenDays(days, '2026-12-14')).toEqual({ days: 3, minutes: 28 })
    expect(Object.keys(lastSevenDays(days, '2026-12-14')).sort()).toEqual(['days', 'minutes'])
  })
})

describe('library filters (S19)', () => {
  const entry = (id: string, kind: 'item' | 'circuit', tags: string[], it?: Partial<ItemDoc>): LibraryEntry => ({
    id, kind, tags, savedAt: SEED.now,
    ...(kind === 'item'
      ? { item: item(id, it) }
      : { circuit: { ...SEED.circuits.ci_rio_warmup, id, name: `Circuit ${id}` } }),
  })
  const lib = [
    entry('triples', 'item', ['triples'], { title: 'Triple steps in place', tags: ['footwork'] }),
    entry('anchor', 'item', ['#Anchor'], { title: 'Settle the anchor', type: 'note' }),
    entry('video', 'item', [], { title: 'Stretch demo', type: 'video', tags: ['anchor'], owner: { kind: 'user', id: 'u_maya' } }),
    entry('blues', 'item', [], { title: 'Slow blues', type: 'playlist', tags: ['musicality'] }),
    entry('morning', 'circuit', ['triples']),
  ]
  const names = (id: string) => ({ u_maya: 'Maya', u_rio: 'Coach Rio' })[id] ?? ''
  const ids = (q: Parameters<typeof filterLibrary>[1]) => filterLibrary(lib, q, names).map((e) => e.id)

  it('filters by kind; songs and playlists share a chip', () => {
    expect(ids({ kind: 'all', tag: null, q: '' })).toHaveLength(5)
    expect(ids({ kind: 'drill', tag: null, q: '' })).toEqual(['triples'])
    expect(ids({ kind: 'song', tag: null, q: '' })).toEqual(['blues'])
    expect(ids({ kind: 'circuit', tag: null, q: '' })).toEqual(['morning'])
    expect(kindCounts(lib)).toEqual({ all: 5, drill: 1, video: 1, song: 1, note: 1, circuit: 1 })
  })
  it('filters by tag, mine and the owner’s, case and # ignored', () => {
    expect(normTag('#Anchor ')).toBe('anchor')
    expect(ids({ kind: 'all', tag: 'anchor', q: '' })).toEqual(['anchor', 'video'])
    expect(ids({ kind: 'all', tag: 'triples', q: '' })).toEqual(['triples', 'morning'])
    expect(allTags(lib).slice(0, 2)).toEqual(['anchor', 'triples'])
  })
  it('searches titles, tags and owners, every word', () => {
    expect(ids({ kind: 'all', tag: null, q: 'triple' })).toEqual(['triples', 'morning'])
    expect(ids({ kind: 'all', tag: null, q: 'in place' })).toEqual(['triples'])
    expect(ids({ kind: 'all', tag: null, q: 'maya' })).toEqual(['video'])
    expect(ids({ kind: 'all', tag: null, q: '#musicality' })).toEqual(['blues'])
    expect(ids({ kind: 'all', tag: null, q: 'slow nothing' })).toEqual([])
    expect(ids({ kind: 'note', tag: 'anchor', q: 'settle' })).toEqual(['anchor'])
  })
})

describe('the due queue through the DataClient, on a fake clock', () => {
  it('is ordered by due date, trimmed to the budget, and moves as drills are rated and time passes', async () => {
    let now = new Date(SEED.now)
    const c = createFakeClient({ now: () => now })
    // Seed: anchor due yesterday, sugar due this morning, walk due in 3 days.
    expect((await c.dueDrills(600)).map((d) => d.item.id)).toEqual(['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    expect((await c.dueDrills(60)).map((d) => d.item.id)).toEqual(['it_rio_anchor'])
    expect((await c.dueDrills(1)).length).toBe(1)
    // 60 + 90 s fit in 3 minutes; the walk would make it 3:30.
    expect((await c.dueDrills(180)).map((d) => d.item.id)).toEqual(['it_rio_anchor', 'it_rio_sugar'])

    await c.rateDrill('it_rio_anchor', 'easy')
    await c.rateDrill('it_rio_sugar', 'hard')
    expect((await c.dueDrills(600)).map((d) => d.item.id)).toEqual(['it_rio_sugar', 'it_wren_walk', 'it_rio_anchor'])
    now = new Date(Date.parse(SEED.now) + 30 * 86_400_000)
    const later = await c.dueDrills(600)
    for (let i = 1; i < later.length; i++) expect(Date.parse(later[i].state!.due)).toBeGreaterThanOrEqual(Date.parse(later[i - 1].state!.due))
  })

  it('a logged session lands on the local day and adds to that day', async () => {
    const c = createFakeClient()
    const before = (await c.myStats()).days['2026-12-14']
    const res = await c.logSession({ startedAt: SEED.now, seconds: 60, kind: 'smart', items: ['it_rio_anchor'], tz: 'America/New_York' })
    expect(res.day).toBe(scoring.localDay(SEED.now, 'America/New_York'))
    expect(res.credit.rawSeconds).toBe((before?.rawSeconds ?? 0) + 60)
    expect(Object.entries(c.db.sessions).filter(([k, s]) => k.startsWith('u_me/') && s.seconds === 60 && s.items[0] === 'it_rio_anchor')).toHaveLength(1)
  })
})
