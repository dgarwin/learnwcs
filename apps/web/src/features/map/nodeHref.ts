import type { WorldNode } from '../../data/client.ts'
import type { MapNode } from '../../pixel/MapRendererScene.ts'

/** Where tapping a map node goes. */
export function nodeHref(n: WorldNode): string {
  if (n.kind === 'metro') return '/friends'
  if (n.ref?.kind === 'event') return `/e/${n.ref.id}`
  return `/s/${n.ref?.id ?? n.id}`
}

export const KIND_COLOR: Record<WorldNode['kind'], string> = {
  me: 'var(--gold)', friend: 'var(--teal)', coach: 'var(--purple)', event: 'var(--coral)', metro: 'var(--muted)',
}

export const KIND_LABEL: Record<WorldNode['kind'], string> = {
  me: 'You', friend: 'Friend', coach: 'Coach', event: 'Event', metro: 'Metro',
}

/** The bottom card's title for a node. */
export function cardTitle(n: WorldNode): string {
  if (n.kind === 'me') return 'Your studio'
  if (n.kind === 'friend' || n.kind === 'coach') return `${n.name}’s studio`
  if (n.kind === 'metro') return 'Metro station'
  return n.name
}

/** What a screen reader hears for a pin in the map's hidden list. */
export function describeNode(n: MapNode): string {
  if (n.kind === 'me') return 'You, your home'
  return `${n.name}, ${KIND_LABEL[n.kind]}${n.isNew ? ', something new' : ''}`
}
