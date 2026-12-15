// Small pure helpers for the onboarding screens (kept out of the component
// files so fast refresh works and tests can import them alone).
import { Url, type ItemDoc, type PublicProfile, type WithId } from '@8bit/shared'
import type { StudioItems } from '../../pixel/Studio.tsx'
import type { StudioSlot } from '../../pixel/studio.ts'
import { possessive } from '../content/format.ts'
import { studioFill } from '../studio/slots.ts'
import type { StarterShare } from './draft.ts'

/** A peek at someone's studio from the counts their public profile carries (S1). */
export function previewItems(p: Pick<PublicProfile, 'counts' | 'displayName'>): StudioItems {
  const c = p.counts
  const who = possessive(p.displayName)
  const out: StudioItems = {}
  if (c.video) out.video = { title: `${who} video` }
  if (c.song || c.playlist) out.song = { title: `${who} music` }
  if (c.note) out.note = { title: `${who} note` }
  if (c.drill) out.drill = { title: `${who} drill` }
  return out
}

const TOUR_ORDER: StudioSlot[] = ['video', 'song', 'note', 'drill']

/** The first thing the tour points at (S6): the TV if there is a video, and so on. */
export function tourTarget(items: readonly WithId<ItemDoc>[]): { slot: StudioSlot; id: string } | null {
  const fill = studioFill(items)
  for (const slot of TOUR_ORDER) if (fill.ids[slot]) return { slot, id: fill.ids[slot]! }
  return null
}

/** Is the starter share (S4) filled in enough to save? */
export function shareReady(s: StarterShare | undefined): boolean {
  if (!s) return false
  if (s.type === 'note') return !!s.text?.trim()
  return Url.safeParse(s.url?.trim() ?? '').success
}
