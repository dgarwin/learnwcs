// The world map's art (canvas component "MapView"): the island, roads, pins,
// trees, the Metro's rails and fog over locked regions, drawn once at world
// scale (1 world pixel = 1 canvas pixel) into an offscreen canvas that the
// MapRenderer then blits at an integer scale. Sprites come from spritePixels()
// and walkFrames(), cached as small bitmaps.
import type { DanceMove, SpriteLook } from '@8bit/shared'
import { spritePixels, SPRITE_VIEW, type SpriteArt } from './sprite.ts'

export type MapNodeKind = 'me' | 'friend' | 'coach' | 'event' | 'metro'

/** A pin on the map, already placed (world pixels, integers). */
export interface MapNode {
  id: string
  kind: MapNodeKind
  name: string
  x: number
  y: number
  look?: SpriteLook
  isNew: boolean
}

export interface MapEdge {
  from: string
  to: string
}

export interface MapRect {
  x: number
  y: number
  w: number
  h: number
}

/** A locked region under fog. */
export interface MapRegion extends MapRect {
  id: string
  label: string
}

/** Someone dancing beside their house: their own move, or the plain dance. */
export interface MapWalker {
  id: string
  look?: SpriteLook
  move?: DanceMove
}

export interface MapScene {
  nodes: MapNode[]
  roads: MapEdge[]
  regions: MapRegion[]
  island: MapRect
  bounds: MapRect
  /** Pins drawn faded (filtered out). */
  dimmed?: ReadonlySet<string>
}

/** The layout grid: one pin per cell. Trees grow on cell corners, where roads never run. */
export const MAP_CELL = { w: 112, h: 96 } as const

export const MAP_COLORS = {
  sea: '#1b3a5c',
  wave: '#2c5a85',
  grass: '#3f6b3a',
  sand: '#d8c38a',
  road: '#d8c38a',
  tree: '#244a24',
  trunk: '#6b4a32',
  outline: '#141018',
  wall: '#e8dcc4',
  door: '#4a2c1a',
  rail: '#7a7f8c',
  fog: '#d8dbe6',
  gold: '#ffc94a',
  coral: '#ff7a66',
  teal: '#3fd6c4',
  purple: '#8a7bff',
  grey: '#8b8fa3',
} as const

/** Roof (and label border) colour per kind, as in the mockup. */
export const KIND_ROOF: Record<MapNodeKind, string> = {
  me: MAP_COLORS.gold, friend: MAP_COLORS.teal, coach: MAP_COLORS.purple, event: MAP_COLORS.coral, metro: MAP_COLORS.grey,
}

const KIND_W: Record<MapNodeKind, number> = { me: 24, friend: 20, coach: 24, event: 32, metro: 32 }

/** A pin's tappable box relative to its point (world pixels). */
export function pinBox(kind: MapNodeKind): MapRect {
  const w = KIND_W[kind]
  return { x: -w / 2 - 3, y: -26, w: w + 6, h: 38 }
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

/** The building for a pin, centred on (x, y): the mockup's house, with a flag for events and coaches. */
export function drawPin(ctx: Ctx, n: MapNode) {
  const { x, y } = n
  const w = KIND_W[n.kind]
  const h2 = w / 2
  const roof = KIND_ROOF[n.kind]
  const C = MAP_COLORS
  // outline, walls, roof, door: the mockup's draw order
  rect(ctx, C.outline, x - h2 - 1, y - 11, w + 2, 22)
  rect(ctx, C.outline, x - h2 - 3, y - 11, w + 6, 8)
  rect(ctx, C.outline, x - h2 + 1, y - 15, w - 2, 2)
  rect(ctx, n.kind === 'metro' ? '#c9ccd6' : C.wall, x - h2, y - 3, w, 13)
  rect(ctx, roof, x - h2 - 2, y - 10, w + 4, 6)
  rect(ctx, roof, x - h2 + 2, y - 14, w - 4, 4)
  if (n.kind === 'metro') {
    // A wide station: two doors and an "M" plate.
    rect(ctx, C.door, x - 12, y + 3, 6, 7)
    rect(ctx, C.door, x + 6, y + 3, 6, 7)
    rect(ctx, C.outline, x - 5, y - 2, 10, 7)
    rect(ctx, '#f5f0e6', x - 4, y - 1, 8, 5)
    rect(ctx, C.outline, x - 3, y, 1, 3)
    rect(ctx, C.outline, x + 2, y, 1, 3)
    rect(ctx, C.outline, x - 2, y, 1, 1)
    rect(ctx, C.outline, x + 1, y, 1, 1)
    rect(ctx, C.outline, x - 1, y + 1, 2, 1)
  } else {
    rect(ctx, C.door, x - 3, y + 3, 6, 7)
  }
  if (n.kind === 'event') {
    // The mockup's flag on the big hall.
    rect(ctx, C.outline, x + 6, y - 24, 1, 10)
    rect(ctx, C.coral, x + 7, y - 24, 6, 4)
  } else if (n.kind === 'coach') {
    // A pennant and a star window: the coach's studio.
    rect(ctx, C.outline, x + h2 - 3, y - 24, 1, 10)
    rect(ctx, C.purple, x + h2 - 2, y - 24, 5, 3)
    rect(ctx, C.purple, x + h2 - 2, y - 21, 3, 1)
    rect(ctx, C.gold, x - 8, y - 1, 3, 1)
    rect(ctx, C.gold, x - 7, y - 2, 1, 3)
  } else if (n.kind === 'me') {
    // A little chimney, so home reads as home.
    rect(ctx, C.outline, x + 5, y - 19, 5, 6)
    rect(ctx, '#b5452b', x + 6, y - 18, 3, 4)
  }
  if (n.isNew) drawNewMarker(ctx, x + h2 + 2, y - 28)
}

/** A gold "!" bubble: something new there since your last visit. */
function drawNewMarker(ctx: Ctx, x: number, y: number) {
  rect(ctx, MAP_COLORS.outline, x - 1, y - 1, 9, 12)
  rect(ctx, MAP_COLORS.gold, x, y, 7, 10)
  rect(ctx, MAP_COLORS.outline, x + 3, y + 2, 1, 4)
  rect(ctx, MAP_COLORS.outline, x + 3, y + 7, 1, 1)
  rect(ctx, MAP_COLORS.outline, x + 1, y + 11, 2, 2)
}

/** A dotted road, across then down (the mockup's 4×4 dots every 9 px). */
function drawRoad(ctx: Ctx, a: MapNode, b: MapNode) {
  ctx.fillStyle = MAP_COLORS.road
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  for (let x = x0; x <= x1; x += 9) ctx.fillRect(x - 2, a.y - 2, 4, 4)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  for (let y = y0; y <= y1; y += 9) ctx.fillRect(b.x - 2, y - 2, 4, 4)
}

function drawTree(ctx: Ctx, x: number, y: number) {
  rect(ctx, MAP_COLORS.tree, x - 5, y - 6, 10, 6)
  rect(ctx, MAP_COLORS.tree, x - 3, y - 9, 6, 3)
  rect(ctx, MAP_COLORS.trunk, x - 1, y, 2, 3)
}

function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Fog: a faded grass patch with pixel clouds over it. */
function drawFog(ctx: Ctx, r: MapRegion) {
  ctx.globalAlpha = 0.45
  rect(ctx, MAP_COLORS.grass, r.x, r.y, r.w, r.h)
  ctx.globalAlpha = 1
  for (let i = 0; i < 6; i++) {
    const h = hash(`${r.id}#${i}`)
    drawTree(ctx, r.x + 14 + (h % (r.w - 28)), r.y + 16 + ((h >>> 9) % (r.h - 28)))
  }
  ctx.globalAlpha = 0.35
  rect(ctx, MAP_COLORS.fog, r.x - 6, r.y - 6, r.w + 12, r.h + 12)
  ctx.globalAlpha = 0.5
  for (let y = r.y - 4; y < r.y + r.h; y += 14) {
    for (let x = r.x - 4 + ((y >> 1) % 20); x < r.x + r.w; x += 34) {
      rect(ctx, MAP_COLORS.fog, x, y, 18, 4)
      rect(ctx, MAP_COLORS.fog, x + 4, y - 3, 10, 3)
    }
  }
  ctx.globalAlpha = 1
}

/**
 * Paints the scene at world scale into `ctx`, whose (0, 0) is the scene
 * bounds' top-left. Everything static: the sea, the island, trees, roads,
 * rails, fog and pins. Labels, the selection ring and sprites are drawn live.
 */
export function drawScene(ctx: Ctx, scene: MapScene) {
  const { bounds: B, island: I } = scene
  const C = MAP_COLORS
  ctx.save()
  ctx.translate(-B.x, -B.y)
  rect(ctx, C.sea, B.x, B.y, B.w, B.h)
  ctx.fillStyle = C.wave
  for (let y = B.y + 20, row = 0; y < B.y + B.h; y += 40, row++) {
    for (let x = B.x + (row % 2 ? 6 : 26); x < B.x + B.w; x += 44) ctx.fillRect(x, y, 8, 2)
  }
  // The island, with notched corners and a sandy rim.
  rect(ctx, C.grass, I.x, I.y, I.w, I.h)
  rect(ctx, C.sea, I.x, I.y, 40, 30)
  rect(ctx, C.sea, I.x + I.w - 40, I.y, 40, 60)
  rect(ctx, C.sea, I.x, I.y + I.h - 90, 60, 90)
  rect(ctx, C.sea, I.x + I.w - 50, I.y + I.h - 50, 50, 50)
  ctx.globalAlpha = 0.5
  rect(ctx, C.sand, I.x + 4, I.y + 34, 4, I.h - 128)
  rect(ctx, C.sand, I.x + I.w - 8, I.y + 64, 4, I.h - 118)
  ctx.globalAlpha = 1

  const byId = new Map(scene.nodes.map((n) => [n.id, n]))
  // Trees on cell corners, where roads never run.
  const { w: cw, h: ch } = MAP_CELL
  for (let gx = Math.ceil(I.x / cw) - 1; gx * cw < I.x + I.w; gx++) {
    for (let gy = Math.ceil(I.y / ch) - 1; gy * ch < I.y + I.h; gy++) {
      const h = hash(`tree${gx},${gy}`)
      if (h % 3 !== 0) continue
      const x = gx * cw + cw / 2 + ((h >>> 4) % 13) - 6
      const y = gy * ch + ch / 2 + ((h >>> 12) % 9) - 4
      if (x < I.x + 16 || x > I.x + I.w - 16 || y < I.y + 16 || y > I.y + I.h - 16) continue
      drawTree(ctx, x, y)
      if (h % 2) drawTree(ctx, x + 12, y + 5)
    }
  }

  for (const r of scene.roads) {
    const a = byId.get(r.from)
    const b = byId.get(r.to)
    if (a && b) drawRoad(ctx, a, b)
  }

  // Rails from the Metro east, over the water, to the locked regions.
  const metro = byId.get('metro')
  if (metro && scene.regions.length) {
    const end = scene.regions[0].x
    rect(ctx, C.rail, metro.x + 16, metro.y + 6, end - metro.x - 16, 1)
    rect(ctx, C.rail, metro.x + 16, metro.y + 10, end - metro.x - 16, 1)
    ctx.fillStyle = C.trunk
    for (let x = metro.x + 18; x < end; x += 6) ctx.fillRect(x, metro.y + 5, 2, 7)
    const ys = scene.regions.map((r) => r.y + r.h / 2)
    const top = Math.min(metro.y + 6, ...ys)
    const bottom = Math.max(metro.y + 10, ...ys)
    rect(ctx, C.rail, end - 12, top, 1, bottom - top)
    rect(ctx, C.rail, end - 8, top, 1, bottom - top)
  }
  for (const r of scene.regions) drawFog(ctx, r)

  for (const n of scene.nodes) {
    const dim = scene.dimmed?.has(n.id)
    if (dim) ctx.globalAlpha = 0.35
    drawPin(ctx, n)
    if (dim) ctx.globalAlpha = 1
  }
  ctx.restore()
}

/** A canvas to draw on, in the browser or a worker. Null where canvas is unsupported (tests). */
export function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return c.getContext('2d') ? c : null
}

const spriteCache = new Map<string, HTMLCanvasElement | null>()

/** A sprite pose as a 22×30 bitmap (world scale), cached. The sprite's feet are at (11, 28). */
export function spriteBitmap(art: SpriteArt): HTMLCanvasElement | null {
  const key = JSON.stringify(art)
  if (spriteCache.has(key)) return spriteCache.get(key)!
  const c = makeCanvas(SPRITE_VIEW.w, SPRITE_VIEW.h)
  if (c) {
    const ctx = c.getContext('2d')!
    for (const p of spritePixels(art)) {
      ctx.globalAlpha = p.opacity ?? 1
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - SPRITE_VIEW.x, p.y - SPRITE_VIEW.y, p.w, p.h)
    }
    ctx.globalAlpha = 1
  }
  if (spriteCache.size > 600) spriteCache.clear()
  spriteCache.set(key, c)
  return c
}
