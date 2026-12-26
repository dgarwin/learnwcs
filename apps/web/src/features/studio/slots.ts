// What a studio shows: the shelf of awards on the back wall, for what its
// owner made public. Collections first (a book each), then drills (a drill
// each), newest first in each.
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { isPublicCircuit, isPublicItem } from '@8bit/shared'
import type { ShelfAward } from '../../pixel/studio.ts'

/** Newest first, ties by id, so lists and shelves are stable. */
export const byNewest = <T extends { createdAt: string; id: string }>(a: T, b: T) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)

/** A public drill or collection on the shelf, and where it opens. */
export interface ShelfEntry {
  award: ShelfAward
  kind: 'circuit' | 'drill'
  id: string
  title: string
}

/** The shelf: public collections, then public drills (older videos, songs and notes are left out). */
export function studioShelf(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[] = []): ShelfEntry[] {
  const books = [...circuits].filter(isPublicCircuit).sort(byNewest)
    .map((c): ShelfEntry => ({ award: 'book', kind: 'circuit', id: c.id, title: c.name }))
  const drills = [...items].filter((i) => i.type === 'drill' && isPublicItem(i)).sort(byNewest)
    .map((i): ShelfEntry => ({ award: 'drill', kind: 'drill', id: i.id, title: i.title }))
  return [...books, ...drills]
}

/** Just the awards, for <Studio shelf>. */
export const shelfAwards = (shelf: readonly ShelfEntry[]): ShelfAward[] => shelf.map((s) => s.award)

/** Where a drill or a collection opens. */
export const entryHref = (kind: 'circuit' | 'drill', id: string) =>
  kind === 'circuit' ? `/circuits/${encodeURIComponent(id)}` : `/c/${encodeURIComponent(id)}`
