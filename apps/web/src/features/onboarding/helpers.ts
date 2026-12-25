// Small pure helpers for the onboarding screens (kept out of the component
// files so fast refresh works and tests can import them alone).
import type { CircuitDoc, ItemDoc, PublicProfile, WithId } from '@8bit/shared'
import type { StudioItems } from '../../pixel/Studio.tsx'
import type { StudioSlot } from '../../pixel/studio.ts'
import { possessive } from '../content/format.ts'
import { studioFill } from '../studio/slots.ts'
import type { StarterShare } from './draft.ts'

/** A peek at someone's studio from the counts their public profile carries (S1). */
export function previewItems(p: Pick<PublicProfile, 'counts' | 'displayName'>): StudioItems {
  return p.counts.drill ? { drill: { title: `${possessive(p.displayName)} drill` } } : {}
}

const TOUR_ORDER: StudioSlot[] = ['drill', 'circuit']

/** The first thing the tour points at (S6): the drill on the mat, else the circuit on the board. */
export function tourTarget(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[] = []): { slot: StudioSlot; id: string } | null {
  const fill = studioFill(items, circuits)
  for (const slot of TOUR_ORDER) if (fill.ids[slot]) return { slot, id: fill.ids[slot]! }
  return null
}

/** Is the starter drill (S4) filled in enough to save? It needs a name. */
export function shareReady(s: StarterShare | undefined): boolean {
  return !!s?.title?.trim()
}
