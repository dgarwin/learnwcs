import type { WorldNode } from '../../data/client.ts'

/** Where tapping a map node goes. */
export function nodeHref(n: WorldNode): string {
  if (n.kind === 'metro') return '/map'
  if (n.ref?.kind === 'event') return `/e/${n.ref.id}`
  return `/s/${n.ref?.id ?? n.id}`
}

export const KIND_COLOR: Record<WorldNode['kind'], string> = {
  me: 'var(--gold)', friend: 'var(--teal)', coach: 'var(--purple)', event: 'var(--coral)', metro: 'var(--muted)',
}

export const KIND_LABEL: Record<WorldNode['kind'], string> = {
  me: 'You', friend: 'Friend', coach: 'Coach', event: 'Event', metro: 'Metro',
}
