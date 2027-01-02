// S19 library filtering: drills and circuits only, by kind, by tag, and by a search over titles, tags
// and owners. Pure, so it is unit tested without the screen.
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'

export const KINDS = ['all', 'drill', 'circuit', 'playlist'] as const
export type KindFilter = (typeof KINDS)[number]

export const KIND_LABEL: Record<KindFilter, string> = { all: 'All', drill: 'Drills', circuit: 'Collections', playlist: 'Playlists' }

/**
 * The library is drills and circuits, nothing else: no videos, notes or
 * songs, and nothing no longer shared.
 */
export function kindOf(e: LibraryEntry): Exclude<KindFilter, 'all'> | null {
  if (e.circuit) return 'circuit'
  if (e.item?.type === 'playlist') return e.item.url ? 'playlist' : null
  return isDrill(e.item) ? 'drill' : null
}

/** Only drills and circuits: what Practice and Log it list. */
export function practiceOnly(entries: readonly LibraryEntry[]): LibraryEntry[] {
  return entries.filter((e) => { const k = kindOf(e); return k === 'drill' || k === 'circuit' })
}

/** Everything the library lists: drills, collections and playlists. */
export function libraryOnly(entries: readonly LibraryEntry[]): LibraryEntry[] {
  return entries.filter((e) => kindOf(e) !== null)
}

/** A drill can be in a circuit; nothing else can. */
export function isDrill(item: { type: string } | null | undefined): boolean {
  return item?.type === 'drill'
}

/** Your tags on the entry plus the owner's tags on the item, lower case, once each. */
export function tagsOf(e: LibraryEntry): string[] {
  return [...new Set([...e.tags, ...(e.item?.tags ?? [])].map((t) => normTag(t)).filter(Boolean))]
}

export function normTag(t: string): string {
  return t.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-').slice(0, 24)
}

export function titleOf(e: LibraryEntry): string {
  return e.item?.title ?? e.circuit?.name ?? 'Something no longer shared'
}

/** Every tag in the library, most used first, then A to Z. */
export function allTags(entries: readonly LibraryEntry[]): string[] {
  const n = new Map<string, number>()
  for (const e of entries) for (const t of tagsOf(e)) n.set(t, (n.get(t) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

export interface LibraryQuery {
  kind: KindFilter
  tag: string | null
  q: string
}

/** Entries matching every part of the query. `ownerName` lets the search find "wren". */
export function filterLibrary(entries: readonly LibraryEntry[], query: LibraryQuery, ownerName: (id: string) => string = () => '', namesOnly = false): LibraryEntry[] {
  const words = query.q.toLowerCase().split(/\s+/).map((w) => w.replace(/^#/, '')).filter(Boolean)
  return entries.filter((e) => {
    const k = kindOf(e)
    if (!k || (query.kind !== 'all' && k !== query.kind)) return false
    const tags = tagsOf(e)
    if (query.tag && !tags.includes(query.tag)) return false
    if (words.length === 0) return true
    const owner = e.item?.owner.id ?? e.circuit?.owner.id ?? ''
    // namesOnly (Discover): the name and who made it, not the instructions or tags.
    const hay = (namesOnly ? [titleOf(e), ownerName(owner)] : [titleOf(e), e.item?.text ?? '', ...tags, ownerName(owner)]).join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** How many entries each kind chip would show. */
export function kindCounts(entries: readonly LibraryEntry[]): Record<KindFilter, number> {
  const c = { all: 0, drill: 0, circuit: 0, playlist: 0 }
  for (const e of entries) {
    const k = kindOf(e)
    if (!k) continue
    c[k]++
    c.all++
  }
  return c
}


export { missingDrills } from '../../data/client.ts'

/** Things with any of these tags (none picked: everything). */
export function withAnyTag(entries: readonly LibraryEntry[], tags: readonly string[]): LibraryEntry[] {
  if (tags.length === 0) return [...entries]
  return entries.filter((e) => tagsOf(e).some((t) => tags.includes(t)))
}

/** Public things, shaped like library entries (nothing of yours on them: no tags or star). */
export function asEntries(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[]): LibraryEntry[] {
  return [
    ...circuits.map((c): LibraryEntry => ({ id: c.id, kind: 'circuit', tags: [], savedAt: c.createdAt, circuit: c })),
    ...items.map((it): LibraryEntry => ({ id: it.id, kind: 'item', tags: [], savedAt: it.createdAt, item: it })),
  ]
}
