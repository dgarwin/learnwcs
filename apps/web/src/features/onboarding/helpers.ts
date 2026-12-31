// Small pure helpers for the onboarding screens (kept out of the component
// files so fast refresh works and tests can import them alone).
import type { CircuitDoc, ItemDoc, PublicProfile, WithId } from '@8bit/shared'
import type { ShelfAward } from '../../pixel/studio.ts'
import { studioShelf } from '../studio/slots.ts'
import type { StarterShare } from './draft.ts'

/** A peek at someone's shelf from the counts their public profile carries (S1): a drill for each public drill. */
export function previewShelf(p: Pick<PublicProfile, 'counts'>): ShelfAward[] {
  return Array<ShelfAward>(Math.min(p.counts.drill, 12)).fill('drill')
}

/** The first thing the tour points at (S6): their newest public drill, else their newest public collection. */
export function tourTarget(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[] = []): { slot: 'drill' | 'circuit'; id: string } | null {
  const shelf = studioShelf(items, circuits)
  const first = shelf.find((s) => s.kind === 'drill') ?? shelf[0]
  return first ? { slot: first.kind, id: first.id } : null
}

/** Is the starter drill (S4) filled in enough to save? It needs a name. */
export function shareReady(s: StarterShare | undefined): boolean {
  return !!s?.title?.trim()
}

const NAME_FIRST = ['Smooth', 'Swift', 'Silky', 'Groovy', 'Sly', 'Snappy', 'Mellow', 'Bouncy', 'Slinky', 'Jazzy', 'Breezy', 'Zesty', 'Lucky', 'Sunny', 'Velvet', 'Cosmic', 'Funky', 'Sassy', 'Dapper', 'Nimble']
const NAME_SECOND = ['Anchor', 'Whip', 'Sugar', 'Tuck', 'Slot', 'Ripple', 'Swivel', 'Sway', 'Glide', 'Groove', 'Spin', 'Shimmy', 'Pulse', 'Stretch', 'Twist', 'Bounce', 'Slide', 'Rhythm', 'Step', 'Turn']

/** A dancer name to start with (S5), which they can change: two dance-ish words, like Smooth Anchor. */
export function randomDancerName(rand: () => number = Math.random): string {
  const pick = (xs: readonly string[]) => xs[Math.floor(rand() * xs.length) % xs.length]
  return `${pick(NAME_FIRST)} ${pick(NAME_SECOND)}`
}
