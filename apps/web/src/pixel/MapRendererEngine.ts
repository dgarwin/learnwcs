// The canvas side of <MapRenderer>: camera, input, animation and drawing.
//
// Two stacked canvases, both sized to the screen in device pixels:
// - the background (the prerendered world blitted at an integer scale, plus
//   labels and the selection ring) is redrawn only when the camera, the
//   selection or the scene changes;
// - the foreground holds the sprites in view.
// Each layer is drawn into an OffscreenCanvas and handed to an
// ImageBitmapRenderingContext ("bitmaprenderer"). A 2D canvas in the page
// costs the compositor every frame, even untouched; a bitmap layer does not,
// which is what keeps 30 wanderers cheap on a slow phone. Wanderers step at a
// pixel-art 12.5 fps, so most animation frames draw nothing at all.
// requestAnimationFrame runs only while something moves, and never while the
// page is hidden.
import type { SpriteLook } from '@8bit/shared'
import { walkFrames, type SpriteArt } from './sprite.ts'
import {
  drawScene, KIND_ROOF, makeCanvas, MAP_COLORS, pinBox, spriteBitmap,
  type MapNode, type MapScene, type MapWalker,
} from './MapRendererScene.ts'

/** Zoom steps, in CSS pixels per world pixel. Each is snapped to a whole number of device pixels. */
export const ZOOM_FACTORS = [0.5, 1, 2, 3] as const
const DEFAULT_ZOOM = 1
const MAX_WANDERERS = 30
const WANDER_SPEED = 16 // world px per second
const FRAME_MS = 180
const FLY_MS = 450
/** Wanderers move in whole steps at this interval (pixel-art frame rate). */
const SIM_MS = 80

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** One canvas layer: drawn offscreen and presented as a bitmap where supported, else drawn directly. */
class Layer {
  private readonly el: HTMLCanvasElement
  private readonly bitmap: ImageBitmapRenderingContext | null = null
  private readonly off: OffscreenCanvas | null = null
  readonly ctx: Ctx2D | null
  constructor(el: HTMLCanvasElement, opaque: boolean) {
    this.el = el
    if (typeof OffscreenCanvas !== 'undefined') {
      const bitmap = el.getContext('bitmaprenderer')
      const off = bitmap ? new OffscreenCanvas(1, 1) : null
      const ctx = off?.getContext('2d', { alpha: !opaque }) ?? null
      if (bitmap && off && ctx) {
        this.bitmap = bitmap
        this.off = off
        this.ctx = ctx
        return
      }
    }
    this.ctx = el.getContext('2d', { alpha: !opaque })
  }
  get width() {
    return this.el.width
  }
  get height() {
    return this.el.height
  }
  resize(w: number, h: number) {
    this.el.width = w
    this.el.height = h
    if (this.off) {
      this.off.width = w
      this.off.height = h
    }
  }
  /** Starts a frame: a blank canvas, untransformed, smoothing off. */
  begin(): Ctx2D | null {
    const ctx = this.ctx
    if (!ctx) return null
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (!this.off) ctx.clearRect(0, 0, this.el.width, this.el.height)
    ctx.imageSmoothingEnabled = false
    return ctx
  }
  /** Shows the frame (a zero-copy bitmap handover when offscreen). */
  present() {
    if (this.off && this.bitmap) this.bitmap.transferFromImageBitmap(this.off.transferToImageBitmap())
  }
}

export interface Point {
  x: number
  y: number
}

export interface EngineOptions {
  interactive: boolean
  reducedMotion: boolean
  onSelect?: (id: string | null) => void
}

/** Device pixels per world pixel for a zoom step: always a whole number, at least 1. */
export function deviceScale(zoomIndex: number, dpr: number): number {
  return Math.max(1, Math.round(ZOOM_FACTORS[zoomIndex] * dpr))
}

interface Wanderer {
  id: string
  look?: SpriteLook
  rnd: () => number
  at: string
  prev: string | null
  pts: Point[]
  len: number
  d: number
  pauseAt: number
  pauseLeft: number
  x: number
  y: number
  flip: boolean
  t: number
}

interface Walk {
  pts: Point[]
  len: number
  d: number
  speed: number
  resolve: () => void
}

const lengthOf = (pts: Point[]) => {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y)
  return len
}

/** Where you are after `d` pixels along an axis-aligned polyline, and whether you face left. */
function along(pts: Point[], d: number): { x: number; y: number; left: boolean | null } {
  let rest = d
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const seg = Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
    if (rest <= seg || i === pts.length - 1) {
      const f = seg === 0 ? 1 : Math.min(1, rest / seg)
      const left = b.x === a.x ? null : b.x < a.x
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, left }
    }
    rest -= seg
  }
  const p = pts[pts.length - 1] ?? { x: 0, y: 0 }
  return { x: p.x, y: p.y, left: null }
}

function seedOf(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** What tests and tools can read from the page: window.__map8bit. */
export interface MapDebug {
  ticks: number
  camera: Point
  scale: number
  walkers(): { id: string; x: number; y: number }[]
}

export class MapEngine {
  readonly debug: MapDebug
  private bgl: Layer
  private fgl: Layer
  private simAcc = 0
  private scene: MapScene | null = null
  private world: HTMLCanvasElement | null = null
  private nodes = new Map<string, MapNode>()
  private adj = new Map<string, string[]>()
  private cssW = 0
  private cssH = 0
  private dpr = 1
  private zi = ZOOM_FACTORS.indexOf(DEFAULT_ZOOM)
  private cam: Point = { x: 0, y: 0 }
  private fly: { from: Point; to: Point; t: number } | null = null
  private walk: Walk | null = null
  private meId: string | null = null
  private meLook: SpriteLook | undefined
  private mePos: Point | null = null
  private meFlip = false
  private meT = 0
  private selected: string | null = null
  private walkerSpec: MapWalker[] = []
  private wanderers: Wanderer[] = []
  private raf = 0
  private lastT: number | null = null
  private bgDirty = true
  private fgDirty = true
  private labelWidths = new Map<string, number>()
  private pointers = new Map<number, Point>()
  private gesture: { start: Point; cam: Point; moved: boolean; pinch: number | null } | null = null
  private lastWheel = 0
  private disposed = false
  private readonly bg: HTMLCanvasElement
  private readonly fg: HTMLCanvasElement
  private readonly opts: EngineOptions

  constructor(bg: HTMLCanvasElement, fg: HTMLCanvasElement, opts: EngineOptions) {
    this.bg = bg
    this.fg = fg
    this.opts = opts
    this.bgl = new Layer(bg, true)
    this.fgl = new Layer(fg, false)
    const debug = { ticks: 0, walkers: () => this.wanderers.map((w) => ({ id: w.id, x: w.x, y: w.y })) }
    Object.defineProperty(debug, 'camera', { get: () => ({ ...this.cam }), enumerable: true })
    Object.defineProperty(debug, 'scale', { get: () => this.scale, enumerable: true })
    this.debug = debug as MapDebug
    document.addEventListener('visibilitychange', this.onVisibility)
    if (opts.interactive) {
      fg.addEventListener('pointerdown', this.onDown)
      fg.addEventListener('pointermove', this.onMove)
      fg.addEventListener('pointerup', this.onUp)
      fg.addEventListener('pointercancel', this.onCancel)
      fg.addEventListener('wheel', this.onWheel, { passive: false })
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.raf = 0
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.fg.removeEventListener('pointerdown', this.onDown)
    this.fg.removeEventListener('pointermove', this.onMove)
    this.fg.removeEventListener('pointerup', this.onUp)
    this.fg.removeEventListener('pointercancel', this.onCancel)
    this.fg.removeEventListener('wheel', this.onWheel)
    this.walk?.resolve()
  }

  // ---------- inputs from React ----------

  get scale() {
    return deviceScale(this.zi, this.dpr)
  }

  /** CSS pixels per world pixel at the current zoom. */
  get zoom() {
    return this.scale / this.dpr
  }

  get camera(): Point {
    return { ...this.cam }
  }

  resize(cssW: number, cssH: number, dpr: number) {
    if (cssW === this.cssW && cssH === this.cssH && dpr === this.dpr) return
    this.cssW = cssW
    this.cssH = cssH
    this.dpr = dpr
    for (const l of [this.bgl, this.fgl]) l.resize(Math.max(1, Math.round(cssW * dpr)), Math.max(1, Math.round(cssH * dpr)))
    this.labelWidths.clear()
    this.invalidate()
  }

  setScene(scene: MapScene, meId: string | null) {
    const first = !this.scene
    this.scene = scene
    this.meId = meId
    this.nodes = new Map(scene.nodes.map((n) => [n.id, n]))
    this.adj = new Map()
    for (const r of scene.roads) {
      if (!this.nodes.has(r.from) || !this.nodes.has(r.to)) continue
      if (!this.adj.has(r.from)) this.adj.set(r.from, [])
      if (!this.adj.has(r.to)) this.adj.set(r.to, [])
      this.adj.get(r.from)!.push(r.to)
      this.adj.get(r.to)!.push(r.from)
    }
    for (const list of this.adj.values()) list.sort()
    this.meLook = meId ? this.nodes.get(meId)?.look : undefined
    const home = meId ? this.nodes.get(meId) : undefined
    if (!this.walk) this.mePos = home ? { x: home.x + 24, y: home.y + 10 } : null
    this.world = makeCanvas(scene.bounds.w, scene.bounds.h)
    if (this.world) drawScene(this.world.getContext('2d')!, scene)
    if (first) this.cam = home ? { x: home.x, y: home.y } : { x: scene.bounds.x + scene.bounds.w / 2, y: scene.bounds.y + scene.bounds.h / 2 }
    this.cam = this.clamp(this.cam)
    this.startWanderers()
    this.invalidate()
  }

  setWalkers(walkers: MapWalker[]) {
    this.walkerSpec = walkers
    this.startWanderers()
    this.invalidate()
  }

  setSelected(id: string | null) {
    if (id === this.selected) return
    this.selected = id
    this.bgDirty = true
    this.kick()
  }

  /** Moves the camera to a world point: a short flight, or a jump with reduced motion. */
  flyTo(p: Point, instant = false) {
    const to = this.clamp({ x: Math.round(p.x), y: Math.round(p.y) })
    if (instant || this.opts.reducedMotion || !this.scene) {
      this.fly = null
      this.cam = to
      this.invalidate()
      return
    }
    this.fly = { from: { ...this.cam }, to, t: 0 }
    this.kick()
  }

  recenter() {
    const home = this.meId ? this.nodes.get(this.meId) : undefined
    if (home) this.flyTo({ x: home.x, y: home.y })
  }

  zoomBy(step: number) {
    const zi = Math.max(0, Math.min(ZOOM_FACTORS.length - 1, this.zi + step))
    if (zi === this.zi) return
    this.zi = zi
    this.invalidate()
  }

  get zoomIndex() {
    return this.zi
  }

  /** Walks your sprite along `pts` (world pixels); resolves on arrival. The camera follows. */
  walkAlong(pts: Point[]): Promise<void> {
    this.walk?.resolve()
    if (!pts.length) return Promise.resolve()
    const start = this.mePos ?? pts[0]
    const path = [start, ...pts]
    const len = lengthOf(path)
    if (this.opts.reducedMotion || len === 0) {
      this.mePos = { ...path[path.length - 1] }
      this.flyTo(this.mePos, true)
      return Promise.resolve()
    }
    const seconds = Math.min(2.4, Math.max(0.6, len / 90))
    return new Promise((resolve) => {
      this.walk = { pts: path, len, d: 0, speed: len / seconds, resolve }
      this.fly = null
      this.kick()
    })
  }

  // ---------- the loop ----------

  private invalidate() {
    this.bgDirty = true
    this.fgDirty = true
    this.kick()
  }

  private moving() {
    return !!this.fly || !!this.walk || (this.wanderers.length > 0 && !this.opts.reducedMotion)
  }

  private kick() {
    if (this.disposed || this.raf || document.hidden) return
    if (!this.moving() && !this.bgDirty && !this.fgDirty) return
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (t: number) => {
    this.raf = 0
    if (this.disposed || document.hidden) return
    this.debug.ticks++
    const dt = this.lastT === null ? 0 : Math.min(100, t - this.lastT)
    this.lastT = t
    this.update(dt)
    this.draw()
    if (this.moving()) this.kick()
    else this.lastT = null
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
      this.lastT = null
    } else {
      this.invalidate()
    }
  }

  private update(dt: number) {
    if (this.fly) {
      this.fly.t += dt / FLY_MS
      const f = easeInOut(Math.min(1, this.fly.t))
      const { from, to } = this.fly
      this.cam = { x: Math.round(from.x + (to.x - from.x) * f), y: Math.round(from.y + (to.y - from.y) * f) }
      if (this.fly.t >= 1) {
        this.cam = { ...to }
        this.fly = null
      }
      this.bgDirty = true
    }
    if (this.walk) {
      const w = this.walk
      w.d = Math.min(w.len, w.d + (w.speed * dt) / 1000)
      const p = along(w.pts, w.d)
      if (p.left !== null) this.meFlip = p.left
      this.mePos = { x: Math.round(p.x), y: Math.round(p.y) }
      this.meT += dt
      this.cam = this.clamp(this.mePos)
      this.bgDirty = true
      if (w.d >= w.len) {
        this.walk = null
        w.resolve()
      }
    }
    if (this.walk) this.fgDirty = true
    if (!this.opts.reducedMotion && this.wanderers.length) {
      this.simAcc += dt
      while (this.simAcc >= SIM_MS) {
        this.simAcc -= SIM_MS
        for (const w of this.wanderers) this.stepWanderer(w, SIM_MS)
        this.fgDirty = true
      }
    }
  }

  // ---------- wanderers ----------

  private startWanderers() {
    if (!this.scene) return
    const ids = [...this.nodes.keys()]
    const out: Wanderer[] = []
    for (const spec of this.walkerSpec.slice(0, MAX_WANDERERS)) {
      const rnd = rng(seedOf(spec.id))
      const home = this.nodes.has(spec.id) && this.adj.has(spec.id) ? spec.id : ids.find((id) => this.adj.has(id))
      if (!home) continue
      const w: Wanderer = {
        id: spec.id, look: spec.look, rnd, at: home, prev: null, pts: [], len: 0, d: 0,
        pauseAt: -1, pauseLeft: 0, x: 0, y: 0, flip: false, t: 0,
      }
      this.nextLeg(w)
      w.d = rnd() * w.len
      const p = along(w.pts, w.d)
      w.x = Math.round(p.x)
      w.y = Math.round(p.y)
      out.push(w)
    }
    this.wanderers = out
  }

  private nextLeg(w: Wanderer) {
    const options = this.adj.get(w.at) ?? []
    if (!options.length) {
      const n = this.nodes.get(w.at)!
      w.pts = [{ x: n.x, y: n.y }]
      w.len = 0
      return
    }
    const fresh = options.length > 1 ? options.filter((o) => o !== w.prev) : options
    const to = fresh[Math.floor(w.rnd() * fresh.length)]
    const a = this.nodes.get(w.at)!
    const b = this.nodes.get(to)!
    const corner = w.at < to ? { x: b.x, y: a.y } : { x: a.x, y: b.y }
    w.pts = [{ x: a.x, y: a.y }, corner, { x: b.x, y: b.y }]
    w.len = lengthOf(w.pts)
    w.d = 0
    w.prev = w.at
    w.at = to
    w.pauseAt = w.rnd() < 0.4 ? w.len * (0.3 + 0.4 * w.rnd()) : -1
  }

  private stepWanderer(w: Wanderer, dt: number) {
    w.t += dt
    if (w.len === 0) return
    if (w.pauseLeft > 0) {
      w.pauseLeft -= dt
      return
    }
    const next = w.d + (WANDER_SPEED * dt) / 1000
    if (w.pauseAt >= 0 && w.d < w.pauseAt && next >= w.pauseAt) {
      w.d = w.pauseAt
      w.pauseAt = -1
      w.pauseLeft = 1000 + w.rnd() * 1500
    } else {
      w.d = next
    }
    if (w.d >= w.len) this.nextLeg(w)
    const p = along(w.pts, w.d)
    if (p.left !== null) w.flip = p.left
    w.x = Math.round(p.x)
    w.y = Math.round(p.y)
  }

  // ---------- drawing ----------

  /** Device-pixel offset of world (0, 0): whole pixels, so every world pixel is an exact s×s block. */
  private origin() {
    const s = this.scale
    return { s, ox: Math.round(this.bg.width / 2 - this.cam.x * s), oy: Math.round(this.bg.height / 2 - this.cam.y * s) }
  }

  private draw() {
    if (this.bgDirty) {
      this.drawBackground()
      this.bgDirty = false
      this.fg.dataset.cameraX = String(this.cam.x)
      this.fg.dataset.cameraY = String(this.cam.y)
      this.fg.dataset.zoom = String(this.zoom)
      this.fg.dataset.ready = this.scene ? '1' : ''
      this.fgDirty = true
    }
    if (this.fgDirty) {
      this.drawForeground()
      this.fgDirty = false
    }
  }

  private drawBackground() {
    const ctx = this.bgl.begin()
    const scene = this.scene
    if (!ctx) return
    const W = this.bgl.width
    const H = this.bgl.height
    ctx.fillStyle = MAP_COLORS.sea
    ctx.fillRect(0, 0, W, H)
    if (scene && this.world) this.paintBackground(ctx, scene, this.world, W, H)
    this.bgl.present()
  }

  private paintBackground(ctx: Ctx2D, scene: MapScene, world: HTMLCanvasElement, W: number, H: number) {
    const { s, ox, oy } = this.origin()
    const B = scene.bounds
    // Only the part of the prerendered world that is on screen.
    const i0 = Math.max(0, Math.floor(-ox / s - B.x))
    const j0 = Math.max(0, Math.floor(-oy / s - B.y))
    const i1 = Math.min(world.width, Math.ceil((W - ox) / s - B.x))
    const j1 = Math.min(world.height, Math.ceil((H - oy) / s - B.y))
    if (i1 > i0 && j1 > j0) {
      ctx.drawImage(world, i0, j0, i1 - i0, j1 - j0, ox + (B.x + i0) * s, oy + (B.y + j0) * s, (i1 - i0) * s, (j1 - j0) * s)
    }
    const sel = this.selected ? this.nodes.get(this.selected) : undefined
    if (sel) {
      const t = Math.max(2, Math.round(3 * this.dpr))
      const x = ox + (sel.x - 20) * s
      const y = oy + (sel.y - 19) * s
      const w = 40 * s
      const h = 36 * s
      ctx.fillStyle = MAP_COLORS.gold
      ctx.fillRect(x, y, w, t)
      ctx.fillRect(x, y + h - t, w, t)
      ctx.fillRect(x, y, t, h)
      ctx.fillRect(x + w - t, y, t, h)
    }
    // Labels in screen pixels, so text stays sharp at every zoom.
    const showAll = this.zoom >= 0.9
    for (const n of scene.nodes) {
      if (scene.dimmed?.has(n.id)) continue
      if (!showAll && n.id !== this.selected && n.id !== this.meId) continue
      const cx = ox + n.x * s
      const top = oy + (n.y + 13) * s
      if (cx < -200 * this.dpr || cx > W + 200 * this.dpr || top < -40 * this.dpr || top > H) continue
      this.label(ctx, n.name, cx, top, KIND_ROOF[n.kind], false)
    }
    for (const r of scene.regions) {
      const cx = ox + (r.x + r.w / 2) * s
      const top = oy + (r.y + 8) * s
      if (cx < -200 * this.dpr || cx > W + 200 * this.dpr || top < -40 * this.dpr || top > H) continue
      this.label(ctx, `${r.label} · by train`, cx, top, MAP_COLORS.grey, true)
    }
  }

  /** The mockup's label pill: dark, with a 2px border in the pin's colour (dashed for locked regions). */
  private label(ctx: Ctx2D, text: string, cx: number, top: number, line: string, dashed: boolean) {
    const d = this.dpr
    const fontPx = Math.round(12 * d)
    ctx.font = `700 ${fontPx}px Figtree, system-ui, sans-serif`
    const key = `${fontPx}|${text}`
    let tw = this.labelWidths.get(key)
    if (tw === undefined) {
      tw = Math.ceil(ctx.measureText(text).width)
      this.labelWidths.set(key, tw)
    }
    const pad = Math.round(6 * d)
    const b = Math.max(1, Math.round(2 * d))
    const h = Math.round(19 * d)
    const w = tw + 2 * pad + 2 * b
    const x = Math.round(cx - w / 2)
    ctx.fillStyle = line
    if (dashed) {
      const dash = Math.round(4 * d)
      for (let i = 0; i < w; i += dash * 2) {
        ctx.fillRect(x + i, top, Math.min(dash, w - i), b)
        ctx.fillRect(x + i, top + h - b, Math.min(dash, w - i), b)
      }
      for (let j = 0; j < h; j += dash * 2) {
        ctx.fillRect(x, top + j, b, Math.min(dash, h - j))
        ctx.fillRect(x + w - b, top + j, b, Math.min(dash, h - j))
      }
    } else {
      ctx.fillRect(x, top, w, h)
    }
    ctx.fillStyle = 'rgba(11, 11, 13, 0.9)'
    ctx.fillRect(x + b, top + b, w - 2 * b, h - 2 * b)
    ctx.fillStyle = dashed ? '#d6d6de' : '#f5f0e6'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x + b + pad, top + h / 2 + Math.round(d * 0.5))
  }

  private drawForeground() {
    const ctx = this.fgl.begin()
    if (!ctx || !this.scene) return
    const { s, ox, oy } = this.origin()
    const W = this.fgl.width
    const H = this.fgl.height
    const sprite = (art: SpriteArt, x: number, y: number, dy = 0) => {
      const dx = ox + (x - 11) * s
      const dyy = oy + (y - 28 + dy) * s
      const w = 22 * s
      const h = 30 * s
      if (dx + w < 0 || dyy + h < 0 || dx > W || dyy > H) return
      const bmp = spriteBitmap(art)
      if (!bmp) return
      ctx.drawImage(bmp, dx, dyy, w, h)
    }
    for (const w of this.wanderers) {
      if (w.pauseLeft > 0) {
        sprite({ look: w.look, pose: 'dance', flip: Math.floor(w.t / 400) % 2 === 0 }, w.x, w.y)
      } else {
        const f = walkFrames(w.look, w.flip)[Math.floor(w.t / FRAME_MS) % 2]
        sprite(f, w.x, w.y, f.dy)
      }
    }
    if (this.mePos) {
      if (this.walk) {
        const f = walkFrames(this.meLook, this.meFlip)[Math.floor(this.meT / FRAME_MS) % 2]
        sprite(f, this.mePos.x, this.mePos.y, f.dy)
      } else {
        sprite({ look: this.meLook }, this.mePos.x, this.mePos.y)
      }
    }
    this.fgl.present()
  }

  // ---------- input ----------

  private clamp(p: Point): Point {
    const B = this.scene?.bounds
    if (!B) return p
    return {
      x: Math.round(Math.max(B.x, Math.min(B.x + B.w, p.x))),
      y: Math.round(Math.max(B.y, Math.min(B.y + B.h, p.y))),
    }
  }

  /** The pin under a screen point (CSS pixels from the canvas' top-left), if any. */
  hitTest(cssX: number, cssY: number): string | null {
    if (!this.scene) return null
    const z = this.zoom
    const wx = this.cam.x + (cssX - this.cssW / 2) / z
    const wy = this.cam.y + (cssY - this.cssH / 2) / z
    const slack = 22 / z // a finger is about 44 CSS px across
    let best: string | null = null
    let bestD = Infinity
    for (const n of this.scene.nodes) {
      if (this.scene.dimmed?.has(n.id)) continue
      const b = pinBox(n.kind)
      const dx = Math.max(n.x + b.x - wx, 0, wx - (n.x + b.x + b.w))
      const dy = Math.max(n.y + b.y - wy, 0, wy - (n.y + b.y + b.h + 20))
      const d = Math.hypot(dx, dy)
      if (d <= slack && d < bestD) {
        bestD = d
        best = n.id
      }
    }
    return best
  }

  private local(e: PointerEvent | WheelEvent): Point {
    const r = this.fg.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private onDown = (e: PointerEvent) => {
    this.fg.setPointerCapture?.(e.pointerId)
    this.pointers.set(e.pointerId, this.local(e))
    this.fly = null
    if (this.pointers.size === 1) {
      this.gesture = { start: this.local(e), cam: { ...this.cam }, moved: false, pinch: null }
    } else if (this.pointers.size === 2 && this.gesture) {
      this.gesture.moved = true
      this.gesture.pinch = this.spread()
    }
  }

  private spread() {
    const [a, b] = [...this.pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  private onMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId) || !this.gesture) return
    const p = this.local(e)
    this.pointers.set(e.pointerId, p)
    const g = this.gesture
    if (this.pointers.size >= 2) {
      // Pinch: whole zoom steps once the fingers have spread or closed far enough.
      const now = this.spread()
      if (g.pinch && now / g.pinch > 1.4) {
        this.zoomBy(1)
        g.pinch = now
      } else if (g.pinch && now / g.pinch < 0.7) {
        this.zoomBy(-1)
        g.pinch = now
      }
      return
    }
    const dx = p.x - g.start.x
    const dy = p.y - g.start.y
    if (!g.moved && Math.hypot(dx, dy) < 6) return
    g.moved = true
    const z = this.zoom
    this.cam = this.clamp({ x: g.cam.x - dx / z, y: g.cam.y - dy / z })
    this.invalidate()
  }

  private onUp = (e: PointerEvent) => {
    const g = this.gesture
    const was = this.pointers.size
    this.pointers.delete(e.pointerId)
    if (this.pointers.size === 0) this.gesture = null
    else if (g) {
      const [rest] = [...this.pointers.values()]
      this.gesture = { start: rest, cam: { ...this.cam }, moved: true, pinch: null }
    }
    if (g && !g.moved && was === 1) {
      const p = this.local(e)
      this.opts.onSelect?.(this.hitTest(p.x, p.y))
    }
  }

  private onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId)
    if (this.pointers.size === 0) this.gesture = null
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const now = performance.now()
    if (now - this.lastWheel < 200 || e.deltaY === 0) return
    this.lastWheel = now
    this.zoomBy(e.deltaY < 0 ? 1 : -1)
  }
}
