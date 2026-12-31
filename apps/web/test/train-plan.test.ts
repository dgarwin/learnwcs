// WS-TRAIN pure helpers: plans (a circuit, Practice's mix of drills and
// circuits), lengths, the 7-day summary, the library filters and editing
// rules, and sessions through the fake DataClient.
import { SEED, SessionDoc, scoring, type ItemDoc, type WithId } from '@8bit/shared'
import { describe, expect, it } from 'vitest'
import type { LibraryEntry } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { allTags, filterLibrary, kindCounts, libraryOnly, missingDrills, normTag, practiceOnly } from '../src/features/library/filter.ts'
import { editHref, entryTagsFor, isMine, startTags } from '../src/features/library/edit.ts'
import {
  circuitPlan, clock, decodeMix, encodeMix, lastSevenDays, lengthLabel, mixPlan, parseMinutes, stepSeconds, totalSeconds,
} from '../src/features/training/plan.ts'

const item = (id: string, extra: Partial<ItemDoc> = {}): WithId<ItemDoc> => ({
  id, owner: { kind: 'user', id: 'u_rio' }, type: 'drill', title: id, tags: [], inStudio: true, visibility: 'public',
  createdAt: SEED.now, ...extra,
})

describe('plans', () => {
  it('Log practice starts at the minutes given, 1 to 120, else 1', () => {
    expect(parseMinutes('5')).toBe(5)
    expect(parseMinutes('120')).toBe(120)
    expect(parseMinutes('121')).toBe(1)
    expect(parseMinutes('2.5')).toBe(1)
    expect(parseMinutes(null)).toBe(1)
  })
  it('Practice’s choices go through the URL and back, and junk is dropped', () => {
    const picks = [{ kind: 'item', id: 'it_rio_anchor', seconds: 90 }, { kind: 'circuit', id: 'ci_rio_warmup' }] as const
    const raw = encodeMix(picks)
    expect(raw).toBe('i.it_rio_anchor.90,c.ci_rio_warmup')
    expect(decodeMix(raw)).toEqual(picks)
    expect(decodeMix('i.x.5,i.y.99999,c.z.3,q.a,i.bad id.60,,c.')).toEqual([
      { kind: 'item', id: 'x', seconds: 10 }, { kind: 'item', id: 'y', seconds: 3600 },
    ])
    expect(decodeMix(null)).toEqual([])
  })
  it('a mix plays drills at the lengths set and collections at their own, in order', () => {
    const c = { ...SEED.circuits.ci_rio_warmup, id: 'ci_rio_warmup' }
    const circuits = new Map([[c.id, c]])
    const p = mixPlan([{ kind: 'item', id: 'it_me_drill', seconds: 45 }, { kind: 'circuit', id: c.id }, { kind: 'circuit', id: 'ci_gone' }], circuits)
    expect(p.steps.map((s) => [s.itemId, s.seconds])).toEqual([['it_me_drill', 45], ['it_wren_walk', 120], ['it_rio_anchor', 180], ['it_rio_sugar', 300]])
    expect(p.kind).toBe('circuit')
    expect(p.title).toBe('Practice')
    expect(mixPlan([{ kind: 'item', id: 'a', seconds: 60 }], circuits).kind).toBe('item')
    expect(mixPlan([{ kind: 'circuit', id: c.id }], circuits).title).toBe(c.name)
  })
  it('sessions saved as smart before smart drills were removed still parse', () => {
    expect(SessionDoc.safeParse({ startedAt: SEED.now, seconds: 60, kind: 'smart', items: [], tz: 'UTC' }).success).toBe(true)
    expect(Object.values(SEED.sessions).some((x) => x.kind === 'smart')).toBe(true)
  })
  it('a collection plays its steps in order at their lengths', () => {
    const c = { ...SEED.circuits.ci_rio_warmup, id: 'ci_rio_warmup' }
    const p = circuitPlan(c)
    expect(p.steps.map((s) => s.itemId)).toEqual(['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar'])
    expect(totalSeconds(p.steps)).toBe(c.totalSec)
    expect(p.kind).toBe('circuit')
  })
  it('step lengths default to a minute and stay within what a collection step allows', () => {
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
      : { circuit: { ...SEED.circuits.ci_rio_warmup, id, name: `Collection ${id}` } }),
  })
  const lib = [
    entry('triples', 'item', ['triples'], { title: 'Triple steps in place', tags: ['footwork'] }),
    entry('anchor', 'item', ['#Anchor'], { title: 'Settle the anchor', type: 'note' }),
    entry('video', 'item', [], { title: 'Stretch demo', type: 'drill', tags: ['anchor'], owner: { kind: 'user', id: 'u_maya' } }),
    entry('blues', 'item', [], { title: 'Slow blues', type: 'playlist', tags: ['musicality'] }),
    entry('morning', 'circuit', ['triples']),
  ]
  const names = (id: string) => ({ u_maya: 'Maya', u_rio: 'Coach Rio' })[id] ?? ''
  const ids = (q: Parameters<typeof filterLibrary>[1]) => filterLibrary(lib, q, names).map((e) => e.id)

  it('is drills and collections only: notes, songs and videos never show', () => {
    expect(ids({ kind: 'all', tag: null, q: '' })).toEqual(['triples', 'video', 'morning'])
    expect(ids({ kind: 'drill', tag: null, q: '' })).toEqual(['triples', 'video'])
    expect(ids({ kind: 'circuit', tag: null, q: '' })).toEqual(['morning'])
    expect(kindCounts(lib)).toEqual({ all: 3, drill: 2, circuit: 1, playlist: 0 })
    expect(practiceOnly(lib).map((e) => e.id)).toEqual(['triples', 'video', 'morning'])
    const vid = entry('clip', 'item', [], { title: 'A clip', type: 'video' })
    expect(practiceOnly([vid])).toEqual([])
    // A playlist with its link is in the library, not on Practice; one without a link (old ones) isn't anywhere.
    const pl = entry('mix', 'item', [], { title: 'Mix', type: 'playlist', url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' })
    expect(libraryOnly([...lib, pl]).map((e) => e.id)).toEqual(['triples', 'video', 'morning', 'mix'])
    expect(practiceOnly([...lib, pl]).map((e) => e.id)).toEqual(['triples', 'video', 'morning'])
    expect(kindCounts([pl])).toEqual({ all: 1, drill: 0, circuit: 0, playlist: 1 })
  })
  it('filters by tag, mine and the owner’s, case and # ignored', () => {
    expect(normTag('#Anchor ')).toBe('anchor')
    expect(ids({ kind: 'all', tag: 'anchor', q: '' })).toEqual(['video'])
    expect(ids({ kind: 'all', tag: 'triples', q: '' })).toEqual(['triples', 'morning'])
    expect(allTags(practiceOnly(lib))[0]).toBe('triples')
  })
  it('searches titles, tags and owners, every word', () => {
    expect(ids({ kind: 'all', tag: null, q: 'triple' })).toEqual(['triples', 'morning'])
    expect(ids({ kind: 'all', tag: null, q: 'in place' })).toEqual(['triples'])
    expect(ids({ kind: 'all', tag: null, q: 'maya' })).toEqual(['video'])
    expect(ids({ kind: 'all', tag: null, q: '#musicality' })).toEqual([])
    expect(ids({ kind: 'all', tag: null, q: 'slow nothing' })).toEqual([])
  })
  it('a collection’s drills belong in the library with it', () => {
    const steps = SEED.circuits.ci_rio_warmup.steps.map((x) => x.itemId)
    const only = [entry('morning', 'circuit', [])]
    expect(missingDrills(only)).toEqual([...new Set(steps)])
    const whole = [...only, ...steps.map((id) => entry(id, 'item', []))]
    expect(missingDrills(whole)).toEqual([])
  })
})

describe('editing in the library', () => {
  const lib = (over: Partial<LibraryEntry>): LibraryEntry => ({ id: 'x', kind: 'item', tags: [], savedAt: SEED.now, ...over })
  it('mine is what I own; an event’s or a friend’s is not', () => {
    expect(isMine(lib({ item: item('x', { owner: { kind: 'user', id: 'u_me' } }) }), 'u_me')).toBe(true)
    expect(isMine(lib({ item: item('x') }), 'u_me')).toBe(false)
    expect(isMine(lib({ item: item('x', { owner: { kind: 'event', id: 'u_me' } }) }), 'u_me')).toBe(false)
    expect(isMine(lib({ item: item('x', { owner: { kind: 'user', id: 'u_me' } }) }), undefined)).toBe(false)
  })
  it('Edit opens the item form back to the library, or the collection editor; nothing for what is gone', () => {
    expect(editHref(lib({ item: item('it_a') }))).toBe('/library/add?edit=it_a&back=%2Flibrary')
    expect(editHref(lib({ kind: 'circuit', circuit: { ...SEED.circuits.ci_rio_warmup, id: 'ci_b' } }))).toBe('/circuits/new?edit=ci_b')
    expect(editHref(lib({}))).toBeNull()
  })
  it('tags on someone else’s: mine stay on my entry; dropping one of theirs means a copy', () => {
    expect(startTags(['footwork'], ['#Anchor', 'footwork'])).toEqual(['footwork', 'anchor'])
    expect(entryTagsFor(['footwork'], ['footwork', 'anchor'])).toEqual(['anchor'])
    expect(entryTagsFor(['footwork'], ['anchor'])).toBeNull()
    expect(entryTagsFor([], [])).toEqual([])
  })
})

describe('sessions through the DataClient', () => {
  it('a logged session lands on the local day and adds to that day', async () => {
    const c = createFakeClient()
    const before = (await c.myStats()).days['2026-12-14']
    const res = await c.logSession({ startedAt: SEED.now, seconds: 60, kind: 'item', items: ['it_rio_anchor'], tz: 'America/New_York' })
    expect(res.day).toBe(scoring.localDay(SEED.now, 'America/New_York'))
    expect(res.credit.rawSeconds).toBe((before?.rawSeconds ?? 0) + 60)
    expect(Object.entries(c.db.sessions).filter(([k, s]) => k.startsWith('u_me/') && s.seconds === 60 && s.items[0] === 'it_rio_anchor')).toHaveLength(1)
  })
})
