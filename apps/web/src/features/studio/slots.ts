// What fills a studio's two slots: the circuit board on the wall and the drill mat.
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import type { StudioItems } from '../../pixel/Studio.tsx'
import { STUDIO_SLOTS, type StudioSlot } from '../../pixel/studio.ts'

export interface StudioFill {
  /** For <Studio items>: a title per filled slot. */
  items: StudioItems
  /** The drill or circuit each filled slot opens. */
  ids: Partial<Record<StudioSlot, string>>
}

/** Newest first, ties by id, so lists and slots are stable. */
export const byNewest = <T extends { createdAt: string; id: string }>(a: T, b: T) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)

/**
 * The mat shows the newest drill marked "show in my studio", and the board the
 * newest published circuit. Nothing else shows in a studio: videos, songs and
 * notes saved before they were removed are left out.
 */
export function studioFill(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[] = []): StudioFill {
  const out: StudioFill = { items: {}, ids: {} }
  const drill = [...items].filter((i) => i.inStudio && i.type === 'drill').sort(byNewest)[0]
  if (drill) {
    out.ids.drill = drill.id
    out.items.drill = { title: drill.title }
  }
  const circuit = [...circuits].filter((c) => c.published).sort(byNewest)[0]
  if (circuit) {
    out.ids.circuit = circuit.id
    out.items.circuit = { title: circuit.name }
  }
  return out
}

export const filledSlots = (f: StudioFill) => STUDIO_SLOTS.filter((s) => f.ids[s])

/** Where a slot goes when tapped. */
export const slotHref = (slot: StudioSlot, id: string) =>
  slot === 'circuit' ? `/circuits/${encodeURIComponent(id)}` : `/c/${encodeURIComponent(id)}`
