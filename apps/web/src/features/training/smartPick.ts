// Smart practice on the app's side: the drills to pick from, the filters
// (tags, and how each felt last time), the order they're listed in, and how
// many are ticked to start. How a drill ranks lives in `likelihood`: change
// it there.
import { skipWeight, type ItemDoc, type SmartFeel, type SmartFilters, type SmartSource, type WithId } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'
import { suggestions, type Recents } from '../library/assess.ts'
import { normTag } from '../library/filter.ts'

export type Skips = Readonly<Record<string, number>>

export const NO_FILTERS: SmartFilters = { tags: [], feel: [] }

/**
 * How high a drill ranks: its place in the order it comes in (spaced practice
 * for your library, top drills then newest for Discover), lower the more you
 * skipped it.
 */
export function likelihood(rank: number, skips: number): number {
  return skipWeight(skips) / (rank + 1)
}

/** A drill the way Smart practice sees it. */
export interface SmartDrill {
  id: string
  item: WithId<ItemDoc>
  /** Lower case, once each. */
  tags: readonly string[]
  from: SmartSource
}

const tidy = (tags: readonly string[]) => [...new Set(tags.map(normTag).filter(Boolean))]

export const libraryDrills = (entries: readonly LibraryEntry[]): SmartDrill[] =>
  entries.flatMap((e) => (e.item ? [{ id: e.id, item: e.item, tags: tidy([...e.tags, ...e.item.tags]), from: 'library' as const }] : []))

/** Discover's drills you haven't saved. */
export const discoverDrills = (items: readonly WithId<ItemDoc>[], saved: ReadonlySet<string>): SmartDrill[] =>
  items.filter((it) => !saved.has(it.id)).map((it) => ({ id: it.id, item: it, tags: tidy(it.tags), from: 'discover' as const }))

/** How it felt the last time you rated it; new if never. */
export const feelOf = (id: string, rated: Recents): SmartFeel => rated[id]?.rating ?? 'new'

/** Any of the tags (none ticked: any), and any of the feels (none ticked: any). */
export function fits(d: SmartDrill, f: SmartFilters, rated: Recents): boolean {
  if (f.tags.length && !f.tags.some((t) => d.tags.includes(normTag(t)))) return false
  if (f.feel.length && !f.feel.includes(feelOf(d.id, rated))) return false
  return true
}

/**
 * The drills that fit, best first by `likelihood`. Your library comes in
 * spaced-practice order (Suggested: due and hard first); Discover in its own.
 */
/** What comes first (Settings > Smart practice): drills that felt like this, and done in the last month or not. */
export interface SmartPrefer {
  difficulty: SmartFeel
  age: 'month' | 'older'
}

const MONTH_MS = 30 * 24 * 3600 * 1000
/** How much a preference lifts a drill: each one it meets doubles it. */
export const PREFER_WEIGHT = 2

/**
 * The drills that fit, best first by `likelihood`. Your library comes in
 * spaced-practice order (Suggested: due and hard first); Discover in its own.
 * Each preference a drill meets (`prefer`) doubles how high it ranks.
 */
export function ranked(
  drills: readonly SmartDrill[], f: SmartFilters, rated: Recents, skips: Skips,
  library: readonly LibraryEntry[] = [], now: Date = new Date(), prefer?: SmartPrefer,
): SmartDrill[] {
  const fit = drills.filter((d) => fits(d, f, rated))
  let order = fit
  if (fit.some((d) => d.from === 'library')) {
    const ids = new Set(fit.map((d) => d.id))
    const ranking = suggestions(library.filter((e) => e.item && ids.has(e.id)), rated, now, fit.length)
    const at = new Map(ranking.map((id, i) => [id, i]))
    order = [...fit].sort((a, b) => (at.get(a.id) ?? Infinity) - (at.get(b.id) ?? Infinity))
  }
  const lift = (d: SmartDrill) => {
    if (!prefer) return 1
    const last = rated[d.id]?.at
    const recent = !!last && now.getTime() - Date.parse(last) < MONTH_MS
    return (feelOf(d.id, rated) === prefer.difficulty ? PREFER_WEIGHT : 1) * (recent === (prefer.age === 'month') ? PREFER_WEIGHT : 1)
  }
  return order
    .map((d, i) => ({ d, w: likelihood(i, skips[d.id] ?? 0) * lift(d) }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.d)
}

/** What Show more adds each time: up to this many from your library, and as many from Discover. */
export const SMART_MORE = 2
/** How many are ticked to start. */
export const SMART_TICKED = 3

/**
 * What's listed, and what's ticked to start: `counts.library` of your best
 * (the first SMART_TICKED ticked), and `counts.discover` from Discover, not
 * ticked. Short of SMART_TICKED ticked from your library: Discover's best
 * fill the ticked places (unless Discover is set to none). Each Show more (`more`) adds up to SMART_MORE of each.
 */
export function smartList(library: readonly SmartDrill[], discover: readonly SmartDrill[], counts: { library: number; discover: number }, more: number): {
  shown: SmartDrill[]
  ticked: string[]
  hasMore: boolean
} {
  const lib = library.slice(0, counts.library + more * SMART_MORE)
  const libTicked = lib.slice(0, SMART_TICKED)
  // Discover set to none: none from Discover at all, not even to fill in.
  const discTicked = counts.discover > 0 ? discover.slice(0, SMART_TICKED - libTicked.length) : []
  const disc = discover.slice(0, Math.max(discTicked.length, counts.discover) + more * SMART_MORE)
  return {
    shown: [...lib, ...disc],
    ticked: [...libTicked, ...discTicked].map((d) => d.id),
    hasMore: library.length > lib.length || discover.length > disc.length,
  }
}
