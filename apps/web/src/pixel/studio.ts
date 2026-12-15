// The studio room as data. A port of the canvas component "Studio"
// (Studio.dc.html): a 240×150 scene with wall, string lights, a poster, the
// floor boards and four item slots. Pure, so share images can reuse it.
import type { Room } from '@8bit/shared'

export const STUDIO_W = 240
export const STUDIO_H = 150

export type StudioSlot = 'video' | 'song' | 'note' | 'drill'
export const STUDIO_SLOTS: readonly StudioSlot[] = ['video', 'song', 'note', 'drill']
export const ROOMS: readonly Room[] = ['den', 'loft', 'garage', 'rooftop']

export interface RoomColors {
  wall: string
  floor: string
  accent: string
}

/**
 * Wall, floor and accent for each room. `den` is the mockup's default. The
 * others reuse colours from the canvas: the event studio's plum and gold
 * (EventAdded), the grey kit of the record player, and the night-sea blue of
 * the world map with the purple roof colour.
 */
export const ROOM_COLORS: Record<Room, RoomColors> = {
  den: { wall: '#2b2350', floor: '#6b4a32', accent: '#ff7a66' },
  loft: { wall: '#4a1f2e', floor: '#8a6a3a', accent: '#ffc94a' },
  garage: { wall: '#3b3b45', floor: '#2a2a30', accent: '#5fbf6a' },
  rooftop: { wall: '#1b3a5c', floor: '#7a5a3a', accent: '#8a7bff' },
}

export interface StudioShape {
  /** One rectangle or an SVG path of rectangles. */
  rect?: [x: number, y: number, w: number, h: number]
  d?: string
  fill: string
  opacity?: number
}

const R = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`

function lights(i: number) {
  let d = ''
  for (let x = 6, k = 0; x < STUDIO_W; x += 14, k++) if (k % 3 === i) d += R(x, 6, 2, 2)
  return d
}

/** The room itself, in draw order (everything up to the item slots). */
export function roomShapes(c: RoomColors): StudioShape[] {
  return [
    { rect: [0, 0, 240, 72], fill: c.wall },
    { rect: [0, 58, 240, 2], fill: '#000000', opacity: 0.18 },
    { rect: [0, 5, 240, 1], fill: '#000000', opacity: 0.45 },
    { d: lights(0), fill: '#ffc94a' },
    { d: lights(1), fill: '#3fd6c4' },
    { d: lights(2), fill: '#ff7a66' },
    { rect: [18, 16, 26, 34], fill: c.accent },
    { rect: [21, 19, 20, 11], fill: '#0b0b0d' },
    { rect: [27, 21, 8, 7], fill: c.accent },
    { rect: [21, 33, 20, 2], fill: '#f5f0e6' },
    { rect: [21, 37, 14, 2], fill: '#f5f0e6' },
    { rect: [21, 41, 17, 2], fill: '#f5f0e6' },
    { rect: [0, 70, 240, 3], fill: '#1a1420' },
    { rect: [0, 73, 240, 77], fill: c.floor },
    {
      d: 'M0 84h240v1H0zM0 96h240v1H0zM0 108h240v1H0zM0 120h240v1H0zM0 132h240v1H0zM0 144h240v1H0zM40 73h1v11h-1zM130 73h1v11h-1zM80 85h1v11h-1zM190 85h1v11h-1zM20 97h1v11h-1zM150 97h1v11h-1zM100 109h1v11h-1zM210 109h1v11h-1zM60 121h1v11h-1zM170 121h1v11h-1zM30 133h1v11h-1zM120 133h1v11h-1z',
      fill: '#000000',
      opacity: 0.22,
    },
  ]
}

/** The art for each item slot, as in the mockup (TV, record player, note, drill mat). */
export const SLOT_SHAPES: Record<StudioSlot, StudioShape[]> = {
  video: [
    { rect: [60, 54, 36, 2], fill: '#8d6b47' },
    { rect: [62, 56, 32, 15], fill: '#7a5a3a' },
    { rect: [66, 60, 24, 1], fill: '#5a3f27' },
    { rect: [74, 48, 8, 6], fill: '#2a2a30' },
    { rect: [58, 22, 40, 27], fill: '#1d1d22' },
    { rect: [61, 25, 34, 21], fill: '#224a52' },
    { d: 'M74 30h2v11h-2zM76 31h2v9h-2zM78 32h2v7h-2zM80 33h2v5h-2zM82 34h2v3h-2z', fill: '#f5f0e6' },
  ],
  song: [
    { rect: [174, 54, 46, 2], fill: '#8d6b47' },
    { rect: [176, 56, 42, 15], fill: '#7a5a3a' },
    { rect: [180, 47, 34, 7], fill: '#2a2a30' },
    { rect: [184, 45, 22, 3], fill: '#0b0b0d' },
    { rect: [193, 45, 4, 2], fill: '#ffc94a' },
    { rect: [208, 42, 2, 6], fill: '#b2b2bd' },
    { d: 'M188 30h1v8h-1zM185 37h4v2h-4zM199 25h1v8h-1zM196 32h4v2h-4zM200 25h3v1h-3z', fill: '#ffc94a' },
  ],
  note: [
    { rect: [28, 112, 24, 17], fill: '#f5f0e6' },
    { rect: [28, 112, 3, 17], fill: '#ff7a66' },
    { d: 'M34 116h15v1H34zM34 120h15v1H34zM34 124h11v1H34z', fill: '#8a8a96' },
  ],
  drill: [
    { rect: [150, 118, 68, 24], fill: '#1f6f68' },
    { rect: [150, 118, 68, 2], fill: '#3fd6c4' },
    { d: 'M160 124h4v6h-4zM170 129h4v6h-4zM184 124h4v6h-4zM194 129h4v6h-4zM206 124h4v6h-4z', fill: '#f5f0e6', opacity: 0.85 },
  ],
}

/** Where each slot's art sits (studio units): the tap target covers it. */
export const SLOT_BOUNDS: Record<StudioSlot, [x: number, y: number, w: number, h: number]> = {
  video: [58, 22, 40, 49],
  song: [174, 25, 46, 46],
  note: [28, 112, 24, 17],
  drill: [150, 118, 68, 24],
}

export const SLOT_LABEL: Record<StudioSlot, string> = { video: 'Video', song: 'Song', note: 'Note', drill: 'Drill' }

/** Which slot an item type shows in: playlists sit on the record player. */
export function slotFor(type: 'video' | 'song' | 'playlist' | 'note' | 'drill'): StudioSlot {
  return type === 'playlist' ? 'song' : type
}

/** Where the owner stands: sprite scale 2 in studio units, feet on the boards between the TV and the mat. */
export const OWNER_SPOT = { x: 98, y: 80, scale: 2 } as const

export function shapeSvg(s: StudioShape): string {
  const op = s.opacity === undefined ? '' : ` fill-opacity="${s.opacity}"`
  if (s.rect) return `<rect x="${s.rect[0]}" y="${s.rect[1]}" width="${s.rect[2]}" height="${s.rect[3]}" fill="${s.fill}"${op}/>`
  return `<path d="${s.d}" fill="${s.fill}"${op}/>`
}

/** A standalone SVG of a studio (no hotspots), for share images. */
export function studioSvgString(opts: { room?: Room; colors?: RoomColors; slots?: Partial<Record<StudioSlot, boolean>>; scale?: number }): string {
  const c = opts.colors ?? ROOM_COLORS[opts.room ?? 'den']
  const s = Math.max(1, Math.round(opts.scale ?? 1))
  let body = roomShapes(c).map(shapeSvg).join('')
  for (const slot of STUDIO_SLOTS) if (opts.slots?.[slot]) body += SLOT_SHAPES[slot].map(shapeSvg).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${STUDIO_W * s}" height="${STUDIO_H * s}" viewBox="0 0 ${STUDIO_W} ${STUDIO_H}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`
}
