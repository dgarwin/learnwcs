// S19 library filtering: by kind, by tag, and by a search over titles, tags
// and owners. Pure, so it is unit tested without the screen.
import type { LibraryEntry } from '../../data/client.ts'

export const KINDS = ['all', 'drill', 'video', 'song', 'note', 'circuit'] as const
export type KindFilter = (typeof KINDS)[number]

export const KIND_LABEL: Record<KindFilter, string> = {
  all: 'All', drill: 'Drills', video: 'Videos', song: 'Songs', note: 'Notes', circuit: 'Circuits',
}

/** What À la carte (the library opened from Train) shows: things you can practice. */
export const PRACTICE_KINDS: readonly Exclude<KindFilter, 'all'>[] = ['drill', 'video', 'circuit']

/** Only the entries you can practice. */
export function practiceOnly(entries: readonly LibraryEntry[]): LibraryEntry[] {
  return entries.filter((e) => {
    const k = kindOf(e)
    return k !== null && PRACTICE_KINDS.includes(k)
  })
}

/** Songs and playlists share a chip, as in the mockup. */
export function kindOf(e: LibraryEntry): Exclude<KindFilter, 'all'> | null {
  if (e.circuit) return 'circuit'
  if (!e.item) return null
  return e.item.type === 'playlist' ? 'song' : e.item.type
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
export function filterLibrary(entries: readonly LibraryEntry[], query: LibraryQuery, ownerName: (id: string) => string = () => ''): LibraryEntry[] {
  const words = query.q.toLowerCase().split(/\s+/).map((w) => w.replace(/^#/, '')).filter(Boolean)
  return entries.filter((e) => {
    if (query.kind !== 'all' && kindOf(e) !== query.kind) return false
    const tags = tagsOf(e)
    if (query.tag && !tags.includes(query.tag)) return false
    if (words.length === 0) return true
    const owner = e.item?.owner.id ?? e.circuit?.owner.id ?? ''
    const hay = [titleOf(e), e.item?.text ?? '', ...tags, ownerName(owner)].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** How many entries each kind chip would show. */
export function kindCounts(entries: readonly LibraryEntry[]): Record<KindFilter, number> {
  const c = { all: entries.length, drill: 0, video: 0, song: 0, note: 0, circuit: 0 }
  for (const e of entries) {
    const k = kindOf(e)
    if (k) c[k]++
  }
  return c
}
