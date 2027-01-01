// The dancer sprite as data. A port of the canvas component "Sprite"
// (Sprite.dc.html): the same rectangles on the same 20×28 grid, the same
// 1-pixel outline and shadow, the same draw order. Everything here is pure, so
// the React <Sprite>, the canvas map and the satori share images all draw the
// same art from `spritePixels()` / `spriteSvgString()`.
import type { SpriteLook } from '@8bit/shared'

export type Facing = 'front' | 'side' | 'back'
export type Pose = 'stand' | 'dance'
export type Arms = 'down' | 'forward'
export type Legs = 'together' | 'step'
export type SpritePart = 'skin' | 'hair' | 'top' | 'bottom' | 'shoes'

export const FACINGS: readonly Facing[] = ['front', 'side', 'back']
export const POSES: readonly Pose[] = ['stand', 'dance']
export const ARMS: readonly Arms[] = ['down', 'forward']
export const LEGS: readonly Legs[] = ['together', 'step']

/** The body grid. Body pixels stay inside 0..20 × 0..28. */
export const SPRITE_W = 20
export const SPRITE_H = 28
/** The outline reaches one pixel past the grid, so the drawn frame is 22×30 starting at (-1, -1). */
export const SPRITE_VIEW = { x: -1, y: -1, w: 22, h: 30 } as const

export const OUTLINE = '#141018'
export const SHADOW = '#000000'
export const SHADOW_OPACITY = 0.35
/** How many chains a dancer wears (older looks may list more; only these are drawn). */
export const MAX_DRAWN_CHAINS = 2
/**
 * The chains as pixels on the chest, from its top-left corner: a short U at
 * the collar and a longer U below it, a pixel apart. Front: 6 wide; side: 4.
 */
const CHAIN_U_FRONT: [number, number][][] = [
  [[1, 0], [2, 1], [3, 1], [4, 0]],
  [[0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [4, 3], [5, 2], [5, 1]],
]
const CHAIN_U_SIDE: [number, number][][] = [
  [[0, 0], [1, 1], [2, 1], [3, 0]],
  [[0, 3], [1, 4], [2, 4], [3, 3]],
]
/** Chain colours: bright enough to read on any shirt next to the outline. */
export const CHAIN_COLORS = { gold: '#f2b705', silver: '#d4d9e2' } as const

/** The canvas defaults for each part. */
export const DEFAULT_LOOK: SpriteLook = {
  hair: '#4a2a17',
  skin: '#e0a878',
  top: '#ff7a66',
  bottom: '#26324f',
  shoes: '#f5f0e6',
  hairLong: false,
}

export interface SpritePoseProps {
  /** Custom body rectangles (a dance move frame), used in place of the pose. */
  rects?: Rect[]
  /** Custom eye rectangles to go with `rects`. */
  eyes?: [x: number, y: number, w: number, h: number][]
  facing?: Facing
  pose?: Pose
  arms?: Arms
  legs?: Legs
  /** Mirror left to right (the mockup's `flip`). */
  flip?: boolean
}

export interface SpriteArt extends SpritePoseProps {
  /** The shared SpriteLook. `hairLong` is the mockup's `long`. Missing parts use the canvas defaults. */
  look?: Partial<SpriteLook>
}

export type PixelLayer = 'shadow' | 'outline' | 'body' | 'chain' | 'eyes'

export interface SpritePixel {
  x: number
  y: number
  w: number
  h: number
  color: string
  /** Only the shadow is translucent. */
  opacity?: number
  layer: PixelLayer
}

export type Rect = [x: number, y: number, w: number, h: number, part: SpritePart]

/** The body rectangles, exactly as the mockup's renderVals() builds `P`. */
export function spriteRects(art: SpritePoseProps & { long?: boolean }): Rect[] {
  const facing = art.facing ?? 'front'
  const dance = (art.pose ?? 'stand') === 'dance'
  const long = art.long === true
  let P: Rect[]
  if (art.rects) {
    P = [...art.rects]
    if (long && facing !== 'side') P.push([6, 5, 1, 5, 'hair'], [13, 5, 1, 5, 'hair'])
  } else if (facing === 'side') {
    P = [[8, 1, 5, 6, 'skin'], [13, 4, 1, 1, 'skin'], [9, 7, 2, 1, 'skin'], [7, 0, 6, 2, 'hair'], [7, 2, 1, 4, 'hair'], [8, 8, 4, 7, 'top'], [8, 15, 4, 2, 'bottom']]
    if (long) P.push([6, 4, 2, 6, 'hair'])
    if ((art.legs ?? 'together') === 'step') P.push([8, 17, 2, 4, 'bottom'], [6, 21, 2, 4, 'bottom'], [5, 25, 3, 2, 'shoes'], [10, 17, 2, 4, 'bottom'], [12, 21, 2, 4, 'bottom'], [12, 25, 4, 2, 'shoes'])
    else P.push([8, 17, 2, 8, 'bottom'], [10, 17, 2, 8, 'bottom'], [8, 25, 5, 2, 'shoes'])
    if ((art.arms ?? 'down') === 'forward') P.push([11, 9, 4, 2, 'top'], [15, 9, 3, 2, 'skin'])
    else P.push([10, 9, 2, 4, 'top'], [10, 13, 2, 3, 'skin'])
  } else {
    P = [
      [7, 1, 6, 6, facing === 'back' ? 'hair' : 'skin'], [9, 7, 2, 1, 'skin'],
      [6, 0, 8, 2, 'hair'], [6, 2, 1, 3, 'hair'], [13, 2, 1, 3, 'hair'],
      [7, 8, 6, 7, 'top'], [7, 15, 6, 2, 'bottom'],
    ]
    if (long) P.push([6, 5, 1, 5, 'hair'], [13, 5, 1, 5, 'hair'])
    if (dance) {
      P.push(
        [3, 8, 4, 2, 'top'], [0, 8, 3, 2, 'skin'],
        [13, 8, 2, 2, 'top'], [14, 4, 2, 4, 'top'], [14, 0, 2, 4, 'skin'],
        [6, 17, 2, 4, 'bottom'], [4, 21, 2, 4, 'bottom'], [3, 25, 3, 2, 'shoes'],
        [11, 17, 2, 8, 'bottom'], [11, 25, 3, 2, 'shoes'],
      )
    } else {
      P.push(
        [5, 8, 2, 4, 'top'], [5, 12, 2, 4, 'skin'],
        [13, 8, 2, 4, 'top'], [13, 12, 2, 4, 'skin'],
        [7, 17, 2, 8, 'bottom'], [6, 25, 3, 2, 'shoes'],
        [11, 17, 2, 8, 'bottom'], [11, 25, 3, 2, 'shoes'],
      )
    }
  }
  return P
}

/** The mockup's eye rectangles (front: two, side: one, back: none). */
function eyeRects(facing: Facing): [number, number, number, number][] {
  if (facing === 'side') return [[11, 3, 1, 2]]
  if (facing === 'back') return []
  return [[8, 3, 1, 2], [11, 3, 1, 2]]
}

/** The mockup paints the parts in this order, so later parts cover earlier ones. */
const PART_ORDER: readonly SpritePart[] = ['top', 'bottom', 'skin', 'hair', 'shoes']

export function resolveLook(look?: Partial<SpriteLook>): SpriteLook {
  return { ...DEFAULT_LOOK, ...Object.fromEntries(Object.entries(look ?? {}).filter(([, v]) => v !== undefined)) }
}

/** Every colour a sprite with this look can paint (the shadow is #000 at 35%). */
export function spritePalette(look?: Partial<SpriteLook>): string[] {
  const l = resolveLook(look)
  return [OUTLINE, SHADOW, l.top, l.bottom, l.skin, l.hair, l.shoes, ...new Set((l.chains ?? []).map((c) => CHAIN_COLORS[c]))]
}

/**
 * The sprite as rectangles in draw order: shadow, outline, body parts (top,
 * bottom, skin, hair, shoes), eyes. Coordinates are grid pixels: body inside
 * 0..20 × 0..28, outline up to one pixel beyond. Draw them in order on a
 * 22×30 frame offset by (1, 1) and you get the mockup. `flip` is already applied.
 */
export function spritePixels(art: SpriteArt = {}): SpritePixel[] {
  const look = resolveLook(art.look)
  const facing = art.facing ?? 'front'
  let P = spriteRects({ ...art, long: look.hairLong && !look.bald })
  // Bald: no hair; the head (or the back of it) is skin, with the crown rounded over it.
  if (look.bald) {
    const head = P.find((q) => q[3] >= 6 && (q[4] === 'skin' || q[4] === 'hair'))
    P = P.flatMap((q): Rect[] => (q[4] !== 'hair' ? [q] : q === head ? [[q[0], q[1], q[2], q[3], 'skin']] : []))
    if (head) P.push([head[0] + 1, head[1] - 1, head[2] - 2, 1, 'skin'])
  }
  // A crop top: the bottom two rows of the shirt's body show skin (the midriff).
  if (look.crop) {
    const body = P.filter((q) => q[4] === 'top' && q[3] >= 5).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]
    if (body) P.push([body[0], body[1] + body[3] - 2, body[2], 2, 'skin'])
  }
  const mirror = (x: number, w: number) => (art.flip ? SPRITE_W - x - w : x)
  const out: SpritePixel[] = [{ x: mirror(4, 12), y: 27, w: 12, h: 1, color: SHADOW, opacity: SHADOW_OPACITY, layer: 'shadow' }]
  for (const [x, y, w, h] of P) out.push({ x: mirror(x - 1, w + 2), y: y - 1, w: w + 2, h: h + 2, color: OUTLINE, layer: 'outline' })
  for (const part of PART_ORDER) {
    for (const [x, y, w, h, p] of P) if (p === part) out.push({ x: mirror(x, w), y, w, h, color: look[part], layer: 'body' })
  }
  // Chains: U-shaped necklaces on the chest (the biggest piece of shirt), the
  // short one first, the long one below it with a gap between them.
  const chest = P.filter((q) => q[4] === 'top').sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]
  if (chest) {
    const [cx, cy, cw] = chest
    const shapes = cw >= 6 ? CHAIN_U_FRONT : CHAIN_U_SIDE
    const inset = Math.floor((cw - (cw >= 6 ? 6 : 4)) / 2)
    ;(look.chains ?? []).slice(0, MAX_DRAWN_CHAINS).forEach((c, i) => {
      for (const [dx, dy] of shapes[i]) out.push({ x: mirror(cx + inset + dx, 1), y: cy + dy, w: 1, h: 1, color: CHAIN_COLORS[c], layer: 'chain' })
    })
  }
  for (const [x, y, w, h] of art.eyes ?? eyeRects(facing)) out.push({ x: mirror(x, w), y, w, h, color: OUTLINE, layer: 'eyes' })
  return out
}

export interface SpritePath {
  d: string
  fill: string
  opacity?: number
}

const r = (p: SpritePixel) => `M${p.x} ${p.y}h${p.w}v${p.h}h${-p.w}z`

/** The pixels merged into one SVG path per layer and colour, in draw order (as the mockup's <path>s). */
export function spritePaths(art: SpriteArt = {}): SpritePath[] {
  const paths: SpritePath[] = []
  let key = ''
  for (const p of spritePixels(art)) {
    const k = `${p.layer}|${p.color}`
    if (k !== key) {
      paths.push({ d: '', fill: p.color, opacity: p.opacity })
      key = k
    }
    paths[paths.length - 1].d += r(p)
  }
  return paths
}

/** Pixel scale for a target height in CSS px: the nearest multiple of the 28-pixel grid, at least 1. */
export function scaleForHeight(height: number): number {
  return Math.max(1, Math.round(height / SPRITE_H))
}

/** Rendered size in CSS px at an integer scale (the outline frame is 22×30 grid pixels). */
export function spriteBox(scale: number): { width: number; height: number } {
  const s = Math.max(1, Math.round(scale))
  return { width: SPRITE_VIEW.w * s, height: SPRITE_VIEW.h * s }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A standalone SVG document of the sprite (for satori, canvas images or files). */
export function spriteSvgString(art: SpriteArt & { scale?: number; label?: string } = {}): string {
  const { width, height } = spriteBox(art.scale ?? 1)
  const { x, y, w, h } = SPRITE_VIEW
  const a11y = art.label ? ` role="img" aria-label="${esc(art.label)}"` : ' aria-hidden="true"'
  const body = spritePaths(art)
    .map((p) => `<path d="${p.d}" fill="${p.fill}"${p.opacity === undefined ? '' : ` fill-opacity="${p.opacity}"`}/>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" shape-rendering="crispEdges"${a11y}>${body}</svg>`
}

export interface WalkFrame extends SpriteArt {
  /** Vertical offset in grid pixels: the body rises one pixel as the legs pass. */
  dy: number
}

/**
 * A side-facing walk cycle for the map wanderers, built from the leg and arm
 * poses: stride, then pass (legs together, body up a pixel). Alternate them
 * every ~180 ms; pass `flip` to walk left.
 */
export function walkFrames(look?: Partial<SpriteLook>, flip = false): WalkFrame[] {
  const base = { look, facing: 'side', pose: 'stand', arms: 'down', flip } as const
  return [
    { ...base, legs: 'step', dy: 0 },
    { ...base, legs: 'together', dy: -1 },
  ]
}
