// Choices in the studio editor: rooms, the character maker's palettes, the catchphrase limit.
import type { Room } from '@8bit/shared'

export const MAX_CATCHPHRASE = 40

export const ROOM_LABEL: Record<Room, string> = { den: 'Den', loft: 'Loft', garage: 'Garage', rooftop: 'Rooftop' }

/** The character maker's palettes (canvas S2, MakeDancer). */
export const PALETTES = {
  hair: { label: 'Hair colour', colors: ['#1d130e', '#4a2a17', '#8a5a2b', '#d8b25a', '#b5452b', '#8b8fa3'] },
  skin: { label: 'Skin tone', colors: ['#ffd90f', '#f1c9a5', '#e0a878', '#c98b62', '#9a6440', '#6e4428', '#4a2c1a'] },
  top: { label: 'Outfit colour', colors: ['#ff7a66', '#ffc94a', '#3fd6c4', '#8a7bff', '#f5f0e6', '#2a2a31'] },
  bottom: { label: 'Pants', colors: ['#26324f', '#3f6aa8', '#1b1b22', '#b59a6a', '#6b6f7d', '#a8323a'] },
  shoes: { label: 'Shoes', colors: ['#f5f0e6', '#2a2a31'] },
} as const

/** Chains: up to two, each gold or silver (as many as the sprite draws). */
export { MAX_DRAWN_CHAINS as MAX_CHAINS } from '../../pixel/sprite.ts'
export const CHAIN_LABEL = { gold: 'Gold', silver: 'Silver' } as const

export type Part = keyof typeof PALETTES

/** A palette with the current colour kept in it, if it came from somewhere else. */
export function swatches(part: Part, current: string): string[] {
  const list: string[] = [...PALETTES[part].colors]
  return list.some((c) => c.toLowerCase() === current.toLowerCase()) ? list : [current, ...list]
}

/** Events have no room of their own yet: they use the plum and gold of the event canvas (EventAdded). */
export const EVENT_ROOM: Room = 'loft'
