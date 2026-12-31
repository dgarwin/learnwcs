// Smart practice on the app's side: the drills to pick from, the filters
// (tags, and how each felt last time), the order they're listed in, and how
// many are ticked to start. How a drill ranks lives in `likelihood`: change
// it there.
import { SPECIAL_TAGS, isSpecialTag, skipWeight, type ItemDoc, type SmartFeel, type SmartFilters, type SmartSource, type WithId } from '@8bit/shared'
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

/** The tags to filter by: the special tags first, always, then the others on these drills, most used first. */
export function tagOptions(drills: readonly SmartDrill[]): string[] {
  const counts = new Map<string, number>()
  for (const d of drills) for (const t of d.tags) if (!isSpecialTag(t)) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...SPECIAL_TAGS, ...[...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)]
}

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
export function ranked(
  drills: readonly SmartDrill[], f: SmartFilters, rated: Recents, skips: Skips,
  library: readonly LibraryEntry[] = [], now: Date = new Date(),
): SmartDrill[] {
  const fit = drills.filter((d) => fits(d, f, rated))
  let order = fit
  if (fit.some((d) => d.from === 'library')) {
    const ids = new Set(fit.map((d) => d.id))
    const ranking = suggestions(library.filter((e) => e.item && ids.has(e.id)), rated, now, fit.length)
    const at = new Map(ranking.map((id, i) => [id, i]))
    order = [...fit].sort((a, b) => (at.get(a.id) ?? Infinity) - (at.get(b.id) ?? Infinity))
  }
  return order
    .map((d, i) => ({ d, w: likelihood(i, skips[d.id] ?? 0) }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.d)
}
