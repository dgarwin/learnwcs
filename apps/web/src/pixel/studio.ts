// The studio room as data. A port of the canvas component "Studio"
// (Studio.dc.html): a 240×150 scene with wall, string lights, a poster, the
// floor boards and a shelf on the back wall of awards for what the owner made public. Pure, so share images can reuse it.
import type { Room } from '@8bit/shared'

export const STUDIO_W = 240
export const STUDIO_H = 150

/**
 * What stands on the shelf on the back wall: a book for each public
 * collection and a little drill on a stand for each public drill, like
 * awards. Collections first.
 */
export type ShelfAward = 'book' | 'drill'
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

// ---------- the shelf ----------

/** The shelf plank, in studio units: awards stand on its top edge. */
export const SHELF = { x: 54, y: 32, w: 180 } as const
/** Each award's width and the gap after it. */
const AWARD_W: Record<ShelfAward, number> = { book: 5, drill: 9 }
const AWARD_GAP = 2
const BOOK_COLORS = ['#3fd6c4', '#ffc94a', '#8a7bff', '#f5f0e6'] as const
const BOOK_H = [13, 11, 14, 12] as const

/** How many of `awards` fit on the shelf, in order (the rest stay in the list below the room). */
export function shelfFit(awards: readonly ShelfAward[]): number {
  let x = SHELF.x + 4
  let n = 0
  for (const a of awards) {
    if (x + AWARD_W[a] > SHELF.x + SHELF.w - 4) break
    x += AWARD_W[a] + AWARD_GAP
    n++
  }
  return n
}

/** The shelf on the back wall and what stands on it: books for collections, drills on stands for drills. */
export function shelfShapes(awards: readonly ShelfAward[], c: RoomColors): StudioShape[] {
  const top = SHELF.y
  const out: StudioShape[] = [
    // brackets, the plank and its shadow
    { d: `${R(SHELF.x + 6, top + 3, 2, 4)}${R(SHELF.x + SHELF.w - 8, top + 3, 2, 4)}`, fill: '#5a3f27' },
    { rect: [SHELF.x, top, SHELF.w, 3], fill: '#8d6b47' },
    { rect: [SHELF.x, top, SHELF.w, 1], fill: '#b08a5e' },
    { rect: [SHELF.x + 2, top + 3, SHELF.w - 4, 1], fill: '#000000', opacity: 0.3 },
  ]
  let x = SHELF.x + 4
  let book = 0
  for (const a of awards.slice(0, shelfFit(awards))) {
    if (a === 'book') {
      const h = BOOK_H[book % BOOK_H.length]
      const fill = book % 5 === 4 ? c.accent : BOOK_COLORS[book % BOOK_COLORS.length]
      out.push(
        { rect: [x, top - h, 5, h], fill },
        { rect: [x, top - h, 1, h], fill: '#000000', opacity: 0.25 },
        { d: `${R(x + 1, top - h + 2, 3, 1)}${R(x + 1, top - 4, 3, 1)}`, fill: '#0b0b0d', opacity: 0.45 },
      )
      book++
    } else {
      // A drill on a little stand: gold body, grey chuck, cream bit, coral grip.
      out.push(
        { rect: [x, top - 2, 9, 2], fill: '#5a3f27' },
        { rect: [x + 1, top - 3, 7, 1], fill: '#b08a5e' },
        { rect: [x + 1, top - 10, 5, 3], fill: '#ffc94a' },
        { rect: [x + 2, top - 9, 1, 1], fill: '#a87a1e' },
        { rect: [x + 6, top - 10, 1, 3], fill: '#b2b2bd' },
        { rect: [x + 7, top - 9, 2, 1], fill: '#f5f0e6' },
        { rect: [x + 2, top - 7, 2, 4], fill: '#ff7a66' },
      )
    }
    x += AWARD_W[a] + AWARD_GAP
  }
  return out
}

/** Where the owner stands: sprite scale 2 in studio units, feet on the boards under the shelf. */
export const OWNER_SPOT = { x: 98, y: 80, scale: 2 } as const

export function shapeSvg(s: StudioShape): string {
  const op = s.opacity === undefined ? '' : ` fill-opacity="${s.opacity}"`
  if (s.rect) return `<rect x="${s.rect[0]}" y="${s.rect[1]}" width="${s.rect[2]}" height="${s.rect[3]}" fill="${s.fill}"${op}/>`
  return `<path d="${s.d}" fill="${s.fill}"${op}/>`
}

/** A standalone SVG of a studio (no owner), for share images. */
export function studioSvgString(opts: { room?: Room; colors?: RoomColors; shelf?: readonly ShelfAward[]; scale?: number }): string {
  const c = opts.colors ?? ROOM_COLORS[opts.room ?? 'den']
  const s = Math.max(1, Math.round(opts.scale ?? 1))
  const body = [...roomShapes(c), ...shelfShapes(opts.shelf ?? [], c)].map(shapeSvg).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${STUDIO_W * s}" height="${STUDIO_H * s}" viewBox="0 0 ${STUDIO_W} ${STUDIO_H}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`
}
