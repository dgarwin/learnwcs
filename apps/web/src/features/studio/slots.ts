// Which items fill a studio's four slots (TV, record player, notebook, mat).
import type { ItemDoc, WithId } from '@8bit/shared'
import type { StudioItems } from '../../pixel/Studio.tsx'
import { slotFor, STUDIO_SLOTS, type StudioSlot } from '../../pixel/studio.ts'

export interface StudioFill {
  /** For <Studio items>: a title per filled slot. */
  items: StudioItems
  /** The item each filled slot opens. */
  ids: Partial<Record<StudioSlot, string>>
}

/** Newest first, ties by id, so lists and slots are stable. */
export const byNewest = <T extends { createdAt: string; id: string }>(a: T, b: T) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)

/**
 * Each slot shows the newest item marked "show in my studio" of its kind
 * (playlists share the record player with songs).
 */
export function studioFill(items: readonly WithId<ItemDoc>[]): StudioFill {
  const out: StudioFill = { items: {}, ids: {} }
  for (const it of [...items].filter((i) => i.inStudio).sort(byNewest)) {
    const slot = slotFor(it.type)
    if (out.ids[slot]) continue
    out.ids[slot] = it.id
    out.items[slot] = { title: it.title }
  }
  return out
}

export const filledSlots = (f: StudioFill) => STUDIO_SLOTS.filter((s) => f.ids[s])
