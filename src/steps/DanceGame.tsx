// The end-of-week social dance as a little top-down pixel RPG.
// 240x160 pixels, 16px tiles, grid movement, text boxes and menus.
// Everything is drawn in code: no image files, no copied characters.
//
// The script walks through the seven moments of a social dance. Each one
// shows that week's prompt in a text box, then has the player do what the
// prompt says: name a feeling, ask, walk out, find a free slot, sink and rise
// with the beat, lead or follow that week's patterns, speeds or arm heights.
import { useEffect, useRef, useState } from 'react'
import { groove } from '../audio/engine'
import { useStopGrooveOnUnmount, useWakeLock } from '../components/hooks'
import type { StepProps } from './basic'
import { GAME_ORDER, STAGES, WEEKS, shuffle } from '../content/curriculum'

const T = 16
const COLS = 15
const ROWS = 10
const W = T * COLS
const H = T * ROWS
const STEP_MS = 170
const CPS = 48 // typewriter speed, characters per second

type Dir = 'up' | 'down' | 'left' | 'right'
const DXY: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DXY_LIST = Object.values(DXY)

// W wall, D DJ booth, c carpet (waiting area), B bench, F floor, d door.
// Each week you wait on a different side of the floor: left, top, right, bottom.
type Side = 'left' | 'top' | 'right' | 'bottom'
const SIDES: Side[] = ['left', 'top', 'right', 'bottom']
const BENCHES: Record<Side, [number, number][]> = {
  left: [[0, 3], [0, 4], [0, 6], [0, 7]],
  top: [[0, 2], [14, 2]],
  right: [[14, 3], [14, 4], [14, 6], [14, 7]],
  bottom: [[0, 8], [14, 8]],
}
function makeMap(side: Side): string[] {
  const rows = ['WWWWWWWWWWWWWWW', 'WWWWWWWDDDWWWWW']
  for (let y = 2; y <= 8; y++) {
    let r = ''
    for (let x = 0; x < 15; x++) {
      const carpet = side === 'left' ? x <= 2 : side === 'right' ? x >= 13 : side === 'top' ? y === 2 : y === 8
      r += BENCHES[side].some(([bx, by]) => bx === x && by === y) ? 'B' : carpet ? 'c' : 'F'
    }
    rows.push(r)
  }
  rows.push('WdWWWWWWWWWWWWW')
  return rows
}
/** Where everyone stands at the start: you, your partner, and the people waiting with you. */
const START: Record<Side, { you: [number, number, Dir]; partner: [number, number, Dir]; others: [number, number, Dir, boolean][] }> = {
  left: { you: [1, 6, 'up'], partner: [1, 3, 'down'], others: [[0, 4, 'right', true], [0, 7, 'right', true], [2, 8, 'up', false]] },
  top: { you: [2, 2, 'right'], partner: [10, 2, 'left'], others: [[0, 2, 'down', true], [14, 2, 'down', true], [12, 2, 'down', false]] },
  right: { you: [13, 6, 'up'], partner: [13, 3, 'down'], others: [[14, 4, 'left', true], [14, 7, 'left', true], [14, 5, 'left', false]] },
  bottom: { you: [4, 8, 'right'], partner: [11, 8, 'left'], others: [[0, 8, 'up', true], [14, 8, 'up', true], [13, 8, 'left', false]] },
}
const LANES = [6, 9, 12] // slots run up and down the room
const BUSY = [6, 12] // lanes other couples are dancing in
const FREE = 9
const LANE_TOP = 3
const LANE_BOT = 7

interface Pal {
  skin: string
  hair: string
  shirt: string
  pants: string
}
interface Actor {
  x: number
  y: number
  fx: number
  fy: number
  t: number // 1 = standing on (x, y); <1 = travelling from (fx, fy)
  dir: Dir
  pal: Pal
  steps: number
  sit?: boolean
  /** Pixels to sink (+) or rise (-) until `liftUntil`. */
  lift?: number
  liftUntil?: number
}
type Key = Dir | 'A' | 'B'
const ARROW: Record<Dir, string> = { up: '↑', down: '↓', left: '←', right: '→' }

const LEAD: Pal = { skin: '#f1c27d', hair: '#3a2418', shirt: '#ff7a66', pants: '#2b2d5c' }
const FOLLOW: Pal = { skin: '#c68642', hair: '#1d1a2e', shirt: '#3fd6c4', pants: '#3b2a4a' }
// Your partner: the same person in weeks 1 and 2, someone new in weeks 3 and 4.
const PARTNERS: { name: string; pal: Pal }[] = [
  { name: 'SAM', pal: { skin: '#f1c27d', hair: '#c0392b', shirt: '#4cc9f0', pants: '#1b263b' } },
  { name: 'JO', pal: { skin: '#8d5524', hair: '#2d1b12', shirt: '#f15bb5', pants: '#2b2d42' } },
]
const NPCS: Pal[] = [
  { skin: '#e0ac69', hair: '#a0522d', shirt: '#b38cff', pants: '#333344' },
  { skin: '#8d5524', hair: '#111111', shirt: '#ffd166', pants: '#264653' },
  { skin: '#ffdbac', hair: '#e6c35c', shirt: '#7bd389', pants: '#3d3d5c' },
  { skin: '#c68642', hair: '#5a3825', shirt: '#ef476f', pants: '#22223b' },
]

const actor = (x: number, y: number, dir: Dir, pal: Pal, sit = false): Actor => ({ x, y, fx: x, fy: y, t: 1, dir, pal, steps: 0, sit })
const px = (a: Actor) => (a.fx + (a.x - a.fx) * a.t) * T
const py = (a: Actor) => (a.fy + (a.y - a.fy) * a.t) * T

/** One 16x16 person, outlined, facing `dir`. */
function drawPerson(c: CanvasRenderingContext2D, x: number, y: number, dir: Dir, frame: number, p: Pal, sit = false) {
  x = Math.round(x)
  y = Math.round(y)
  const O = '#141018'
  const parts: [number, number, number, number, string][] = []
  const side = dir === 'left' || dir === 'right'
  // legs
  if (sit) parts.push([4, 11, 8, 2, p.pants], [4, 13, 3, 2, O], [9, 13, 3, 2, O])
  else if (side) {
    const a = frame ? 1 : 0
    parts.push([6 - a, 11, 2, 4, p.pants], [8 + a, 11, 2, 4, p.pants], [6 - a, 14, 2, 1, O], [8 + a, 14, 2, 1, O])
  } else {
    const l = frame === 1 ? 1 : 0
    const r = frame === 2 ? 1 : 0
    parts.push([5, 11, 2, 4 - l, p.pants], [9, 11, 2, 4 - r, p.pants], [5, 14 - l, 2, 1, O], [9, 14 - r, 2, 1, O])
  }
  // body and arms
  parts.push([4, 7, 8, 5, p.shirt])
  if (side) parts.push([dir === 'right' ? 6 : 8, 8, 2, 3, p.skin])
  else parts.push([3, 8, 1, 3, p.skin], [12, 8, 1, 3, p.skin])
  // head and hair
  parts.push([4, 1, 8, 7, p.skin])
  if (dir === 'up') parts.push([4, 0, 8, 7, p.hair])
  else if (dir === 'right') parts.push([4, 0, 8, 3, p.hair], [4, 3, 3, 3, p.hair])
  else if (dir === 'left') parts.push([4, 0, 8, 3, p.hair], [9, 3, 3, 3, p.hair])
  else parts.push([4, 0, 8, 3, p.hair], [4, 3, 1, 3, p.hair], [11, 3, 1, 3, p.hair])
  const eyes: [number, number][] = dir === 'down' ? [[6, 4], [9, 4]] : dir === 'right' ? [[10, 4]] : dir === 'left' ? [[5, 4]] : []
  // shadow, outline pass, fill pass, eyes
  c.fillStyle = 'rgba(0,0,0,0.35)'
  c.fillRect(x + 3, y + 14, 10, 2)
  c.fillStyle = O
  for (const [rx, ry, w, h] of parts) c.fillRect(x + rx - 1, y + ry - 1, w + 2, h + 2)
  for (const [rx, ry, w, h, col] of parts) {
    c.fillStyle = col
    c.fillRect(x + rx, y + ry, w, h)
  }
  c.fillStyle = O
  for (const [ex, ey] of eyes) c.fillRect(x + ex, y + ey, 1, 2)
}

/** The room, drawn once. */
function drawRoom(MAP: string[]): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  const R = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  for (let ty = 0; ty < ROWS; ty++)
    for (let tx = 0; tx < COLS; tx++) {
      const x = tx * T
      const y = ty * T
      const k = MAP[ty][tx]
      if (k === 'W' || k === 'D' || k === 'd') {
        R(x, y, T, T, ty === 0 ? '#211a36' : '#2c2348')
        if (ty === 1) R(x, y + 12, T, 4, '#3d3260')
        if (ty === 9) R(x, y, T, 3, '#3d3260')
        if (k === 'd') {
          R(x + 2, y + 2, 12, 14, '#120d1f')
          R(x + 2, y + 2, 12, 1, '#6b5aa6')
        }
      } else if (k === 'F') {
        const plank = (tx + ty) % 2 ? '#b07a45' : '#a36d3c'
        R(x, y, T, T, plank)
        R(x, y + 7, T, 1, '#8a5a30')
        R(x, y + 15, T, 1, '#8a5a30')
        R(x + ((ty * 5) % 16), y, 1, 7, '#8a5a30')
        R(x + ((ty * 5 + 8) % 16), y + 8, 1, 7, '#8a5a30')
        R(x + 2, y + 2, 3, 1, '#c48d55')
      } else {
        R(x, y, T, T, '#5c2c44')
        for (let i = 0; i < 16; i += 4) R(x + i + (ty % 2) * 2, y + ((i * 3) % 16), 1, 1, '#7a3c5a')
        if (k === 'B') {
          R(x + 1, y + 4, 13, 9, '#141018')
          R(x + 2, y + 5, 11, 3, '#8b5a2b')
          R(x + 2, y + 9, 11, 3, '#6e4520')
          R(x + 2, y + 5, 11, 1, '#a8733d')
        }
      }
    }
  // slot lanes, so lining up with the other couples is visible
  for (const lx of LANES)
    for (let ty = 2; ty <= 8; ty++) {
      if (MAP[ty][lx] !== 'F') continue
      c.fillStyle = 'rgba(255,255,255,0.07)'
      c.fillRect(lx * T, ty * T, T, T)
      c.fillStyle = 'rgba(255,255,255,0.18)'
      for (let yy = ty * T; yy < (ty + 1) * T; yy += 4) {
        c.fillRect(lx * T, yy, 1, 2)
        c.fillRect(lx * T + 15, yy, 1, 2)
      }
    }
  // string of lights along the top wall
  c.fillStyle = '#141018'
  for (let xx = 0; xx < W; xx++) c.fillRect(xx, 6 + Math.round(2 * Math.sin((xx / W) * Math.PI * 8)), 1, 1)
  return cv
}

/** The DJ booth front, drawn over the DJ. */
function drawBooth(c: CanvasRenderingContext2D, beat: number) {
  const x = 7 * T
  const y = T + 6
  c.fillStyle = '#141018'
  c.fillRect(x - 1, y - 1, 3 * T + 2, 11)
  c.fillStyle = '#4a4458'
  c.fillRect(x, y, 3 * T, 9)
  c.fillStyle = '#6c6680'
  c.fillRect(x, y, 3 * T, 2)
  for (const cx of [x + 10, x + 38]) {
    c.fillStyle = '#141018'
    c.fillRect(cx - 5, y + 2, 10, 6)
    c.fillStyle = beat % 2 ? '#3fd6c4' : '#ff7a66'
    c.fillRect(cx - 1, y + 4, 2, 2)
  }
}

/** Break text into pages of about three short lines. */
function pages(text: string, max = 88): string[] {
  const out: string[] = []
  let cur = ''
  const sentences = text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [text]
  // A sentence too long for one box is split between words.
  const parts = sentences.flatMap((s) => {
    if (s.length <= max) return [s]
    const bits: string[] = []
    let b = ''
    for (const w of s.split(/(?<=\s)/)) {
      if (b && (b + w).length > max) {
        bits.push(b)
        b = ''
      }
      b += w
    }
    return b ? [...bits, b] : bits
  })
  for (const s of parts) {
    if (cur && (cur + s).length > max) {
      out.push(cur.trim())
      cur = ''
    }
    cur += s
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

interface Ui {
  title: boolean
  end: boolean
  banner: string
  text: string
  more: boolean
  menu: string[] | null
  cursor: number
  hint: string
  /** Show the hint at the bottom, when the top would cover you or the person to ask. */
  hintLow: boolean
  toast: string
}
const EMPTY_UI: Ui = { title: true, end: false, banner: '', text: '', more: false, menu: null, cursor: 0, hint: '', hintLow: false, toast: '' }

class Game {
  ctx: CanvasRenderingContext2D
  map: string[]
  /** Where you stand once the room fills up. */
  start: [number, number, Dir]
  room: HTMLCanvasElement
  player: Actor
  partner: Actor
  npcs: Actor[]
  dj = actor(8, 0, 'down', NPCS[0])
  following = false
  holding = false
  showBang = true
  /** The solo half: just you, and one couple dancing in the far right slot. */
  solo = true
  /** Glowing spots to walk to in Solo Movement. */
  targets: [number, number][] = []
  lanes() {
    return this.solo ? [12] : BUSY
  }
  people() {
    return this.solo ? [this.player] : [this.player, this.partner, ...this.npcs]
  }
  goalLane = false
  fade = 0
  held: Dir | null = null
  dead = false
  ui: Ui = { ...EMPTY_UI }
  push: (ui: Ui) => void
  private aWaiters: (() => void)[] = []
  private keyWaiters: ((k: Key) => void)[] = []
  /** While set, gets every key press the script is not waiting on. */
  keyHandler: ((k: Key) => void) | null = null
  /** Steps per two beats, per dancer, while footwork is on show. */
  speed = new Map<Actor, number>()
  armHigh = false
  spinning: Actor | null = null
  private frameWaiters: { test: () => boolean; done: () => void }[] = []
  private dialog: { pages: string[]; page: number; shown: number; done: () => void } | null = null
  private menuDone: ((i: number) => void) | null = null
  private last = performance.now()
  private toastUntil = 0
  private raf = 0
  private lastBonk = 0
  readonly isLeader: boolean

  constructor(canvas: HTMLCanvasElement, isLeader: boolean, week: number, push: (ui: Ui) => void) {
    this.ctx = canvas.getContext('2d')!
    this.isLeader = isLeader
    this.push = push
    const side = SIDES[(week - 1) % 4]
    this.map = makeMap(side)
    this.room = drawRoom(this.map)
    const st = START[side]
    this.player = actor(7, 5, 'down', isLeader ? LEAD : FOLLOW)
    this.start = st.you
    this.partner = actor(st.partner[0], st.partner[1], st.partner[2], isLeader ? FOLLOW : LEAD)
    this.npcs = st.others.map(([x, y, d, sit], i) => actor(x, y, d, NPCS[i + 1], sit))
    this.raf = requestAnimationFrame(this.loop)
  }

  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
  }

  set(p: Partial<Ui>) {
    this.ui = { ...this.ui, ...p }
    this.push(this.ui)
  }

  // ---- script helpers
  nextA() {
    return new Promise<void>((r) => this.aWaiters.push(r))
  }
  nextKey() {
    return new Promise<Key>((r) => this.keyWaiters.push(r))
  }
  private emit(k: Key) {
    if (this.keyWaiters.length) this.keyWaiters.splice(0).forEach((r) => r(k))
    else this.keyHandler?.(k)
  }
  /** Where the music is: is the nearest beat a boom, and is the press close enough to it? */
  beat() {
    const pos = groove.position()
    const nb = Math.round(pos)
    const off = Math.abs(pos - nb) * groove.spb * 1000
    return { boom: ((nb % 2) + 2) % 2 === 0, ok: off < 200 }
  }
  /** Resolves on the next boom. */
  untilBoom() {
    const target = Math.floor(groove.position() / 2) * 2 + 2
    return this.until(() => groove.position() >= target)
  }
  /** Waits for one of `keys` pressed on a boom. Anything off the boom gets a gentle note. */
  async onBoom(keys: Key[]): Promise<Key> {
    for (;;) {
      const k = await this.nextKey()
      if (!keys.includes(k)) continue
      const { boom, ok } = this.beat()
      if (boom && ok) return k
      this.toast(!ok ? 'Wait for the BOOM, then go.' : 'That was the tick. Leaders go on the BOOM.')
    }
  }
  /** The player keeps moving `d` for `tiles` while they hold it; letting go early gets a nudge. */
  async hold(a: Actor, d: Dir, tiles: number, nag: string) {
    for (let i = 0; i < tiles; i++) {
      const start = performance.now()
      let nagged = false
      await this.until(() => {
        if (a.t < 1) return false
        if (this.held === d) return true
        if (!nagged && i > 0 && performance.now() - start > 600) {
          nagged = true
          this.toast(nag)
        }
        return false
      })
      this.step(a, d)
    }
    await this.until(() => a.t >= 1)
  }
  /** Picks until the right answer, saying why the others miss. */
  async insist(question: string, options: string[], why: string[]) {
    for (;;) {
      await this.say(question)
      const i = await this.choose(options)
      if (!why[i]) return i
      await this.say(why[i])
    }
  }
  sink(a: Actor, by: number) {
    a.lift = by
    a.liftUntil = performance.now() + 260
  }
  until(test: () => boolean) {
    return new Promise<void>((done) => this.frameWaiters.push({ test, done }))
  }
  wait(ms: number) {
    const end = performance.now() + ms
    return this.until(() => performance.now() >= end)
  }
  say(text: string) {
    return new Promise<void>((done) => {
      this.dialog = { pages: pages(text), page: 0, shown: 0, done }
      this.set({ text: '', more: false })
    })
  }
  choose(options: string[]) {
    return new Promise<number>((done) => {
      this.menuDone = done
      this.set({ menu: options, cursor: 0 })
    })
  }
  toast(text: string) {
    this.toastUntil = performance.now() + 1800
    this.set({ toast: text })
  }
  async fadeTo(v: number) {
    const from = this.fade
    const start = performance.now()
    await this.until(() => {
      const k = Math.min(1, (performance.now() - start) / 350)
      this.fade = from + (v - from) * k
      return k >= 1
    })
  }
  async walk(a: Actor, dirs: Dir[]) {
    for (const d of dirs) {
      this.step(a, d)
      await this.until(() => a.t >= 1)
    }
  }
  face(a: Actor, d: Dir) {
    a.dir = d
  }

  // ---- input
  pressB() {
    if (this.ui.title || this.ui.end || this.ui.menu || this.dialog) return this.pressA()
    this.emit('B')
  }
  pressA() {
    if (this.ui.title || this.ui.end) {
      this.aWaiters.splice(0).forEach((r) => r())
      return
    }
    if (this.ui.menu && this.menuDone) {
      const i = this.ui.cursor
      const done = this.menuDone
      this.menuDone = null
      this.set({ menu: null })
      groove.blip(undefined, 1180)
      done(i)
      return
    }
    const d = this.dialog
    if (d) {
      const full = d.pages[d.page]
      if (d.shown < full.length) d.shown = full.length
      else if (d.page + 1 < d.pages.length) {
        d.page++
        d.shown = 0
        groove.blip(undefined, 990)
      } else {
        this.dialog = null
        this.set({ text: '', more: false })
        groove.blip(undefined, 990)
        d.done()
      }
      return
    }
    this.aWaiters.splice(0).forEach((r) => r())
    this.emit('A')
  }
  pick(i: number) {
    if (!this.ui.menu) return
    this.set({ cursor: i })
    this.pressA()
  }
  press(d: Dir) {
    if (this.ui.menu) {
      const n = this.ui.menu.length
      if (d === 'up') this.set({ cursor: (this.ui.cursor + n - 1) % n })
      if (d === 'down') this.set({ cursor: (this.ui.cursor + 1) % n })
      return
    }
    this.held = d
    if (!this.dialog) this.emit(d)
  }
  release(d?: Dir) {
    if (!d || this.held === d) this.held = null
  }

  // ---- world
  blocked(x: number, y: number, who: Actor): 'wall' | 'slot' | 'person' | null {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'wall'
    const k = this.map[y][x]
    if (k !== 'F' && k !== 'c') return 'wall'
    if (this.lanes().includes(x) && y >= LANE_TOP && y <= LANE_BOT) return 'slot'
    for (const a of this.people()) if (a !== who && a.x === x && a.y === y) return 'person'
    return null
  }

  step(a: Actor, d: Dir) {
    a.dir = d
    a.fx = a.x
    a.fy = a.y
    a.x += DXY[d][0]
    a.y += DXY[d][1]
    a.t = 0
    a.steps++
  }

  tryMove(d: Dir) {
    const p = this.player
    p.dir = d
    const nx = p.x + DXY[d][0]
    const ny = p.y + DXY[d][1]
    const b = this.blocked(nx, ny, p)
    if (b) {
      const now = performance.now()
      if (b === 'slot' && now - this.lastBonk > 1200) {
        this.lastBonk = now
        groove.blip(undefined, 180)
        this.toast('Bonk! That slot belongs to another couple.')
      }
      return
    }
    const ox = p.x
    const oy = p.y
    this.step(p, d)
    const q = this.partner
    if (this.following && q.t >= 1 && (q.x !== ox || q.y !== oy)) {
      const dx = ox - q.x
      const dy = oy - q.y
      if (Math.abs(dx) + Math.abs(dy) === 1) this.step(q, dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up')
    }
  }

  loop = (now: number) => {
    if (this.dead) return
    const dt = Math.min(64, now - this.last)
    this.last = now
    for (const a of [this.player, this.partner, ...this.npcs]) if (a.t < 1) a.t = Math.min(1, a.t + dt / STEP_MS)
    if (this.free && this.held && this.player.t >= 1) this.tryMove(this.held)
    // typewriter
    const d = this.dialog
    if (d) {
      const full = d.pages[d.page]
      if (d.shown < full.length) d.shown = Math.min(full.length, d.shown + (dt / 1000) * CPS)
      const text = full.slice(0, Math.floor(d.shown))
      const more = d.shown >= full.length
      if (text !== this.ui.text || more !== this.ui.more) this.set({ text, more })
    }
    if (this.ui.toast && now > this.toastUntil) this.set({ toast: '' })
    const low = this.player.y <= 3 || (this.showBang && this.partner.y <= 3)
    if (low !== this.ui.hintLow) this.set({ hintLow: low })
    const ready = this.frameWaiters.filter((w) => w.test())
    if (ready.length) {
      this.frameWaiters = this.frameWaiters.filter((w) => !ready.includes(w))
      ready.forEach((w) => w.done())
    }
    this.draw(now)
    // Lets automated checks see where the player stands.
    this.ctx.canvas.dataset.player = `${this.player.x},${this.player.y}`
    this.ctx.canvas.dataset.partner = `${this.partner.x},${this.partner.y}`
    this.ctx.canvas.dataset.beat = groove.playing ? groove.position().toFixed(3) : ''
    this.raf = requestAnimationFrame(this.loop)
  }

  free = false

  draw(now: number) {
    const c = this.ctx
    const pos = groove.playing ? groove.position() : now / 650
    const beat = Math.floor(pos)
    c.drawImage(this.room, 0, 0)
    // lights pulse with the music: bright on the boom
    const boom = beat % 2 === 0 && pos - beat < 0.35
    const bulbs = ['#ff7a66', '#ffc94a', '#3fd6c4', '#b38cff']
    for (let i = 0; i < 15; i++) {
      const xx = i * 16 + 8
      const yy = 7 + Math.round(2 * Math.sin((xx / W) * Math.PI * 8))
      c.fillStyle = '#141018'
      c.fillRect(xx - 2, yy - 1, 4, 5)
      c.fillStyle = (i + beat) % 2 && !boom ? '#3a3350' : bulbs[(i + beat) % 4]
      c.fillRect(xx - 1, yy, 2, 3)
    }
    if (boom) {
      c.fillStyle = 'rgba(255,201,74,0.10)'
      c.fillRect(3 * T, 2 * T, 12 * T, 7 * T)
    }
    // sparkle on the free slot while you are looking for it
    for (const [tx, ty] of this.targets) {
      const r = 3 + (Math.floor(now / 200) % 2)
      c.fillStyle = 'rgba(255,201,74,0.35)'
      c.fillRect(tx * T + 8 - r - 2, ty * T + 8 - r - 2, (r + 2) * 2, (r + 2) * 2)
      c.fillStyle = '#fff6c4'
      c.fillRect(tx * T + 8 - r, ty * T + 8 - 1, r * 2, 2)
      c.fillRect(tx * T + 8 - 1, ty * T + 8 - r, 2, r * 2)
    }
    if (this.goalLane) {
      for (let i = 0; i < 5; i++) {
        const tw = (Math.floor(now / 180) + i * 3) % 6
        if (tw > 2) continue
        const sx = FREE * T + 3 + ((i * 7) % 10)
        const sy = (LANE_TOP + i) * T + 4 + ((i * 5) % 8)
        c.fillStyle = '#fff6c4'
        c.fillRect(sx, sy - 1, 1, 3)
        c.fillRect(sx - 1, sy, 3, 1)
      }
    }
    // other couples dancing in their slots, in time with the music
    const sprites: { y: number; f: () => void }[] = []
    this.lanes().forEach((lx) => {
      const n = BUSY.indexOf(lx)
      const phase = (((pos + n * 3) % 6) + 6) % 6
      const fy = (LANE_TOP + 0.6 + 1.6 * (1 - Math.cos((phase / 6) * Math.PI * 2)) / 2) * T
      const ly = (LANE_TOP + 3.4) * T
      const bob = beat % 2 ? -1 : 0
      const pa = n ? NPCS[0] : NPCS[3]
      const pb = n ? NPCS[2] : NPCS[1]
      sprites.push({ y: fy, f: () => drawPerson(c, lx * T, fy + bob, 'down', beat % 2 ? 1 : 2, pa) })
      sprites.push({ y: ly, f: () => drawPerson(c, lx * T, ly + bob, 'up', beat % 2 ? 2 : 1, pb) })
      sprites.push({ y: -1, f: () => this.arm(lx * T + 8, fy + 10 + bob, lx * T + 8, ly + 9 + bob) })
    })
    for (const a of this.people()) {
      const ax = px(a)
      const ay = py(a)
      const sp = this.speed.get(a)
      const frame = a.t < 1 ? (a.steps % 2 ? 1 : 2) : sp ? (Math.floor((pos * sp) / 2) % 2 ? 1 : 2) : 0
      const lift = a.liftUntil && now < a.liftUntil ? (a.lift ?? 0) : 0
      const dir = this.spinning === a ? (['down', 'left', 'up', 'right'] as Dir[])[Math.floor(now / 110) % 4] : a.dir
      sprites.push({ y: ay, f: () => drawPerson(c, ax, ay - 2 + lift, dir, frame, a.pal, a.sit) })
      if (sp)
        sprites.push({
          y: 999,
          f: () => {
            for (let i = 0; i < sp; i++) {
              c.fillStyle = '#141018'
              c.fillRect(ax + 8 - sp * 2 + i * 4 - 1, ay + 14, 4, 4)
              c.fillStyle = '#ffc94a'
              c.fillRect(ax + 8 - sp * 2 + i * 4, ay + 15, 2, 2)
            }
          },
        })
    }
    sprites.sort((s1, s2) => s1.y - s2.y).forEach((s) => s.f())
    if (this.holding) {
      const x1 = px(this.player) + 8
      const y1 = py(this.player) + 7
      const x2 = px(this.partner) + 8
      const y2 = py(this.partner) + 7
      if (this.armHigh) {
        // hands joined up above the heads
        const top = Math.min(y1, y2) - 14
        this.arm(x1, y1, (x1 + x2) / 2, top)
        this.arm((x1 + x2) / 2, top, x2, y2)
      } else this.arm(x1, y1, x2, y2)
    }
    // DJ behind the booth
    drawPerson(c, 8 * T, T - 8 + (beat % 2 ? -1 : 0), 'down', 0, NPCS[0])
    drawBooth(c, beat)
    // "!" over the person you can ask
    if (this.showBang && !this.solo) {
      const bx = px(this.partner) + 6
      const by = py(this.partner) - 14 + (Math.floor(now / 300) % 2)
      c.fillStyle = '#141018'
      c.fillRect(bx - 1, by - 1, 6, 11)
      c.fillStyle = '#ffffff'
      c.fillRect(bx, by, 4, 9)
      c.fillStyle = '#e63946'
      c.fillRect(bx + 1, by + 1, 2, 4)
      c.fillRect(bx + 1, by + 6, 2, 2)
    }
    if (this.fade > 0) {
      c.fillStyle = `rgba(8,6,14,${this.fade})`
      c.fillRect(0, 0, W, H)
    }
  }

  arm(x1: number, y1: number, x2: number, y2: number) {
    const c = this.ctx
    c.strokeStyle = '#fff6c4'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5)
    c.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5)
    c.stroke()
  }

  // ---- the story
  async run(week: number, moments: { name: string; line: string }[], bpm: number) {
    // Moments follow GAME_ORDER: the three solo stages, then the four partnered ones.
    // Each opens with any new words it needs, defined right there in the game.
    const b = async (stage: number) => {
      this.set({ banner: `${GAME_ORDER.indexOf(stage) + 1}/7 ${STAGES[stage].name}` })
      for (const t of WEEKS[week - 1].terms.filter((t) => (t.game ?? t.at[0]) === stage)) await this.say(`${t.pattern ? 'NEW PATTERN' : 'NEW WORD'} · ${t.term}: ${t.def}`)
    }
    const p = this.player
    const q = this.partner
    await this.nextA()
    this.set({ title: false })
    if (this.dead) return

    const wk = WEEKS[week - 1]
    const lead = this.isLeader ? p : q
    const fol = this.isLeader ? q : p
    const { name: who, pal } = PARTNERS[week <= 2 ? 0 : 1]
    q.pal = pal
    this.showBang = week % 2 === 1

    // 1. Solo Mindfulness: the room is all yours
    await b(0)
    await this.say(moments[0].line)
    await this.say(`One word for how ${wk.yours} feels right now?`)
    const feel = shuffle(wk.feel).slice(0, 4)
    const word = feel[await this.choose(feel)]
    await this.say(`“${word}.” Noticed. That’s all it takes.`)

    // 2. Solo Movement: walk to each glowing spot, on purpose
    await b(2)
    await this.say(['Walk to each glowing spot, on purpose. You choose the order and the speed.', 'Walk to each glowing spot, letting your chest lead the way.', 'Walk to each glowing spot and feel every step land.', 'Walk to each glowing spot with your arms easy by your sides.'][week - 1])
    this.targets = [
      [4, 4],
      [10, 6],
      [7, 7],
    ]
    this.set({ hint: 'Walk to each glowing spot.' })
    this.free = true
    await this.until(() => {
      if (p.t >= 1) {
        const before = this.targets.length
        this.targets = this.targets.filter(([x, y]) => x !== p.x || y !== p.y)
        if (this.targets.length < before) groove.blip(undefined, 1320)
      }
      return this.targets.length === 0
    })
    this.free = false
    this.held = null
    this.set({ hint: '' })
    await this.say('Every step was your choice. That’s moving on purpose.')

    // 3. Solo Dancing: add the music
    await b(3)
    groove.start(bpm)
    await this.say(['Here comes the music. Listen for boom, tick. Let your body sink on the boom and rise on the tick.', 'Here comes the music. Listen for boom, tick. Let your torso sink on the boom and rise on the tick.', moments[3].line, moments[3].line][week - 1])
    if (week === 3) await this.walkInPlace()
    else await this.sinkRise()

    // Take a seat; the room fills up.
    await this.say('Warm-up done! Go sit on a bench and catch your breath.')
    this.set({ hint: 'Walk next to a bench and press A to sit.' })
    this.free = true
    let bench: [number, number] | undefined
    for (;;) {
      await this.nextA()
      bench = p.t >= 1 ? ([...DXY_LIST].map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number]).find(([x, y]) => this.map[y]?.[x] === 'B')) : undefined
      if (bench) break
    }
    this.free = false
    this.held = null
    this.set({ hint: '' })
    Object.assign(p, { x: bench[0], y: bench[1], fx: bench[0], fy: bench[1], t: 1, sit: true, dir: 'down' as Dir })
    await this.wait(700)
    await this.fadeTo(1)
    await this.wait(900)
    this.solo = false
    const [sx, sy, sd] = this.start
    Object.assign(p, { x: sx, y: sy, fx: sx, fy: sy, t: 1, sit: false, dir: sd })
    await this.fadeTo(0)
    await this.say('The room has filled up. Time to dance with someone!')
    if (week === 4)
      await this.insist('Quick check before you dance with anyone:', ['Fresh shirt, clean hands, mint', 'Straight off the floor, as is'], ['', 'Your partners will thank you for a quick freshen-up. Try again.'])

    // 4. Partner Mindfulness: asking (weeks 1 and 3), or being asked by last week's partner (weeks 2 and 4)
    await b(1)
    const iAsk = week % 2 === 1
    this.showBang = iAsk
    await this.say(moments[1].line)
    if (iAsk) {
      this.set({ hint: 'Walk up to the dancer with the ! and press A.' })
      this.free = true
      // Talk by pressing A while standing next to them.
      for (;;) {
        await this.nextA()
        if (p.t >= 1 && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1) break
      }
      this.free = false
      this.held = null
      this.set({ hint: '' })
      this.faceEachOther()
      for (;;) {
        await this.say('What do you say?')
        const opts = ['“Would you like to dance?”', 'Grab their hand and go', 'Hover nearby and hope']
        const i = await this.choose(opts)
        if (i === 0) break
        await this.say(i === 1 ? `${who}: Whoa! Ask me first?` : `${who}: …? (They have no idea you want to dance.)`)
      }
      this.showBang = false
      await this.say(`${who}: I’d love to!`)
    } else {
      this.showBang = false
      while (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1) await this.walk(q, [q.x !== p.x && Math.abs(q.x - p.x) > (q.y === p.y ? 1 : 0) ? (p.x > q.x ? 'right' : 'left') : p.y > q.y ? 'down' : 'up'])
      this.faceEachOther()
      for (;;) {
        await this.say(`${who}: Hi again! I had so much fun with you last week, would you like to dance?`)
        const i = await this.choose(['“Yes, I’d love to!”', '“No, thank you.”'])
        if (i === 0) break
        await this.say(`${who}: No worries! Enjoy your night.`)
        await this.say('A kind no is always fine, and you never owe a reason. Let’s say yes this time so you can practise.')
      }
      await this.say(`${who}: Yay! Let’s go!`)
    }

    if (week === 2) {
      await this.say('How is your partner standing?')
      await this.choose(['Tall', 'Leaning', 'Twisted', 'Relaxed'])
      await this.say('Nice noticing. Torsos tell you a lot.')
    }
    if (week === 3) await this.insist('Where are you looking?', ['At them', 'At the floor'], ['', 'The floor will still be there. Look at the person.'])
    if (week === 4)
      await this.insist('Offer your hand:', ['Relaxed arm, open hand', 'Stiff arm, straight out', 'Limp and floppy'], ['', 'Ease off. A relaxed arm feels friendlier.', 'Give it a little tone, like you mean it.'])

    // 5. Partner Movement: walk out, find a slot, take hands
    await b(4)
    await this.say(moments[2].line)
    this.following = true
    this.set({ hint: 'Walk onto the wooden dance floor. Your partner follows.' })
    this.free = true
    await this.until(() => p.t >= 1 && this.map[p.y][p.x] === 'F')
    this.free = false
    this.held = null
    this.set({ hint: '' })

    await this.say(week === 2 ? moments[3].line : 'Now find a spot with room to dance.')
    this.goalLane = true
    this.set({ hint: 'Find the free slot, the sparkly lane in line with the other couples.' })
    this.free = true
    await this.until(() => p.t >= 1 && q.t >= 1 && p.x === FREE && p.y >= LANE_TOP && p.y <= LANE_BOT)
    this.free = false
    this.held = null
    this.goalLane = false
    this.following = false
    this.set({ hint: '' })

    await this.reset()

    if (week === 2) await this.say('Lined up with the couples next to you. Nobody’s paths will cross.')

    this.holding = true
    groove.blip(undefined, 1320)
    await this.say(moments[4].line)
    if (week === 1) {
      if (this.isLeader) await this.insist('Before anything else:', ['“Is this comfortable?”', 'Squeeze tighter', 'Just start dancing'], ['', 'Gentle! Check in with them instead.', 'Check in first. It takes one second.'])
      else {
        await this.say(`${who}: Is this comfortable?`)
        const i = await this.choose(['“Yes, feels good!”', '“A little lighter, please.”'])
        await this.say(i ? `${who}: Sure! (Their grip softens.) Saying so is always welcome.` : `${who}: Great!`)
      }
    }
    if (week === 2) {
      p.dir = this.isLeader ? 'left' : 'right'
      const want: Dir = this.isLeader ? 'up' : 'down'
      this.set({ hint: `Turn chest to chest with your partner: press ${ARROW[want]}.` })
      while ((await this.nextKey()) !== want) this.toast('Turn to face your partner.')
      p.dir = want
      this.set({ hint: '' })
    }
    if (week === 3) await this.insist('Eyes up. Where are you looking?', ['At my partner', 'At my feet'], ['', 'Your feet know the way. Eyes on your partner.'])
    if (week === 4) {
      if (this.isLeader) await this.insist('Where do the hands start?', ['Low, near the waist', 'High, above the head'], ['', 'Start low, near the waist. High comes later.'])
      else await this.insist('Your arm feels…', ['Toned, ready', 'Floppy', 'Locked tight'], ['', 'Give it a little tone so you can feel the lead.', 'Soften it. Toned, not tense.'])
    }

    // 6. Partner Dancing: this week's thing
    await b(5)
    await this.say(moments[5].line)
    if (week === 1) await (this.isLeader ? this.lead1() : this.follow1())
    if (week === 2) await (this.isLeader ? this.lead2() : this.follow2())
    if (week === 3) await (this.isLeader ? this.lead3() : this.follow3())
    if (week === 4) await (this.isLeader ? this.lead4() : this.follow4())
    this.set({ hint: '' })

    // 7. West Coast Swing: stretch away
    await b(6)
    await this.say(moments[6].line)
    if (week === 2 && this.isLeader)
      await this.insist('Before you send them back:', ['Glance past them: is the slot clear?', 'Send them back without looking'], ['', 'Look first. Someone could be dancing behind them.'])
    if (week === 4) {
      if (this.isLeader) {
        this.armHigh = true
        this.set({ hint: 'Lower the hands as you settle: press B.' })
        while ((await this.nextKey()) !== 'B') this.toast('Press B to lower the hands.')
      } else await this.wait(500)
      this.armHigh = false
      this.set({ hint: '' })
    }
    await this.stretch(lead, fol)
    if (week === 3) await this.insist('Still looking at your partner?', ['Yes, eyes up', 'Checking my feet'], ['', 'Eyes up! Your feet are doing fine.'])
    if (week === 4) {
      await this.insist('The song ends.', ['“Thank you!”', 'Walk off without a word'], ['', 'A quick thank you goes a long way.'])
      await this.insist('Before the next dance:', ['Grab my towel', 'Straight on, dripping'], ['', 'Towel off first. Your next partner will notice.'])
    }
    this.holding = false
    await this.say(`That’s a whole social dance. Week ${week}, done!`)
    this.set({ end: true, banner: '' })
    await this.nextA()
  }

  /** Puts the couple at the two ends of the free slot, leader at the bottom. */
  async reset() {
    await this.fadeTo(1)
    const lead = this.isLeader ? this.player : this.partner
    const fol = this.isLeader ? this.partner : this.player
    Object.assign(lead, { x: FREE, y: 7, fx: FREE, fy: 7, t: 1, dir: 'up' as Dir })
    Object.assign(fol, { x: FREE, y: 5, fx: FREE, fy: 5, t: 1, dir: 'down' as Dir })
    this.armHigh = false
    this.spinning = null
    await this.fadeTo(0)
  }

  /** Sink on the boom (A), rise on the tick (B), four in a row. */
  async sinkRise() {
    let streak = 0
    const hint = () => this.set({ hint: `A on the BOOM to sink. B on the TICK to rise. ${4 - streak} to go.` })
    hint()
    while (streak < 4 && !this.dead) {
      const k = await this.nextKey()
      if (k !== 'A' && k !== 'B') continue
      const { boom, ok } = this.beat()
      if (ok && (k === 'A') === boom) {
        streak++
        for (const a of [this.player, this.partner]) this.sink(a, k === 'A' ? 2 : -2)
        groove.blip(undefined, k === 'A' ? 700 : 1500)
        hint()
      } else {
        streak = 0
        this.toast(!ok ? 'Listen for the beat, then press.' : boom ? 'That was the BOOM: A to sink.' : 'That was the TICK: B to rise.')
        hint()
      }
    }
    this.set({ hint: '' })
  }

  /** Walk, walk: one step in place on every beat, boom or tick. */
  async walkInPlace() {
    let n = 0
    const hint = () => this.set({ hint: `Step in place on every beat: press A on each BOOM and TICK. ${6 - n} to go.` })
    hint()
    while (n < 6 && !this.dead) {
      if ((await this.nextKey()) !== 'A') continue
      if (this.beat().ok) {
        n++
        this.player.steps++
        this.sink(this.player, 1)
        hint()
      } else {
        n = 0
        this.toast('Step on the beat. Listen: boom, tick.')
        hint()
      }
    }
    this.set({ hint: '' })
  }

  /** Followers keep moving: the follower travels `tiles` along the slot. */
  async travel(fol: Actor, d: Dir, tiles: number) {
    if (fol === this.player) {
      this.set({ hint: `Hold ${ARROW[d]} and keep moving until something changes it.` })
      await this.hold(fol, d, tiles, 'Keep moving! Followers keep going until something changes it.')
    } else await this.walk(fol, Array(tiles).fill(d))
    fol.dir = fol.y < (this.isLeader ? this.player : this.partner).y ? 'down' : 'up'
  }

  // Week 1: leaders initiate on a boom, followers keep moving.
  async lead1() {
    const q = this.partner
    this.set({ hint: 'Press ↓ on a BOOM to draw your partner toward you.' })
    await this.onBoom(['down'])
    this.sink(this.player, 2)
    await this.travel(q, 'down', 1)
    this.set({ hint: 'They keep moving until you change it. Press ↑ on a BOOM to send them back.' })
    await this.onBoom(['up'])
    await this.travel(q, 'up', 2)
  }
  async follow1() {
    const lead = this.partner
    this.set({ hint: 'Wait for your leader. They go on a BOOM.' })
    await this.untilBoom()
    this.sink(lead, 2)
    this.toast('Your leader draws you in!')
    await this.travel(this.player, 'down', 1)
    this.set({ hint: 'Here you are. Wait for the next lead.' })
    await this.untilBoom()
    this.toast('They send you back!')
    await this.travel(this.player, 'up', 2)
  }

  // Week 2: step off the slot or stay in it.
  async pass(side: Dir | null, under: boolean, stepped = false) {
    const lead = this.isLeader ? this.player : this.partner
    const fol = this.isLeader ? this.partner : this.player
    if (!side) {
      // Sugar push: the leader walks backwards, drawing the follower in, then sends them back out.
      this.step(lead, 'down')
      lead.dir = 'up'
      await this.travel(fol, 'down', 1)
      if (fol === this.player) this.set({ hint: 'Your leader walked back in the slot. Wait for them to send you back.' })
      await this.untilBoom()
      await this.travel(fol, 'up', 1)
      return
    }
    if (!stepped) {
      await this.walk(lead, [side])
      lead.dir = 'up'
    }
    if (under) this.armHigh = true
    if (under) this.spinning = fol
    await this.travel(fol, 'down', 3)
    this.spinning = null
    fol.dir = 'up'
    await this.walk(lead, [side === 'left' ? 'right' : 'left'])
    lead.dir = 'down'
    await this.wait(400)
  }
  async lead2() {
    const names: Record<string, string> = { right: 'Left Side Pass', left: 'Right Side Pass', A: 'Sugar Push' }
    const left = new Set(['right', 'left', 'A'])
    while (left.size && !this.dead) {
      const opts = [left.has('right') && '→ step off right', left.has('left') && '← step off left', left.has('A') && 'A then ↓ walk back in the slot'].filter(Boolean)
      this.set({ hint: `On a BOOM: ${opts.join(' · ')}` })
      // A readies a Sugar Push; ↓ on the boom walks backwards to lead it.
      let ready = false
      let k: Key
      for (;;) {
        k = await this.nextKey()
        if (k === 'A') {
          ready = true
          this.toast('Sugar Push ready: ↓ on a BOOM to walk backwards.')
          continue
        }
        if (k === 'down' && !ready) {
          this.toast('Press A first to stay in the slot, then ↓ to walk back.')
          continue
        }
        if (k !== 'left' && k !== 'right' && k !== 'down') continue
        const { boom, ok } = this.beat()
        if (boom && ok) break
        this.toast(!ok ? 'Wait for the BOOM, then go.' : 'That was the tick. Leaders go on the BOOM.')
      }
      if (k === 'down') k = 'A'
      this.set({ hint: '' })
      await this.pass(k === 'A' ? null : (k as Dir), false)
      await this.say(`${names[k]}!${left.has(k) ? '' : ' (You did that one already.)'}`)
      left.delete(k)
      await this.reset()
    }
  }
  async follow2() {
    for (const side of shuffle<Dir | null>(['right', 'left', null])) {
      this.set({ hint: 'Watch your leader. Take whichever path they leave open.' })
      await this.untilBoom()
      if (side) {
        this.toast(`They stepped off to the ${side === 'right' ? 'right' : 'left'}: the slot is open!`)
        await this.pass(side, false)
        await this.say(side === 'right' ? 'Left Side Pass!' : 'Right Side Pass!')
      } else {
        this.toast('They walked backwards in the slot: come in, then back out.')
        await this.pass(null, false)
        await this.say('Sugar Push!')
      }
      await this.reset()
    }
  }

  // Week 3: change step speed (leaders), match it (followers).
  async lead3() {
    const lead = this.player
    const fol = this.partner
    this.speed.set(lead, 2)
    this.speed.set(fol, 2)
    for (const [target, label] of [
      [3, 'Speed up to a triple'],
      [4, 'Speed up to a quad'],
      [3, 'Slow back to a triple'],
      [2, 'Back to walks'],
    ] as [number, string][]) {
      this.set({ hint: `${label}: press ${target > this.speed.get(lead)! ? '↑' : '↓'} on a BOOM.` })
      const want: Dir = target > this.speed.get(lead)! ? 'up' : 'down'
      await this.onBoom([want])
      this.speed.set(lead, target)
      await this.untilBoom()
      this.speed.set(fol, target)
      this.toast('Your partner felt it and matched you.')
      await this.wait(600)
    }
    this.speed.clear()
  }
  async follow3() {
    const lead = this.partner
    const me = this.player
    this.speed.set(lead, 2)
    this.speed.set(me, 2)
    for (const target of [3, 2, 4, 2]) {
      this.set({ hint: 'Keep the speed you have. Watch your leader’s feet.' })
      this.keyHandler = (k) => (k === 'up' || k === 'down') && this.toast('Hold your speed until you feel theirs change.')
      await this.untilBoom()
      await this.untilBoom()
      this.keyHandler = null
      this.speed.set(lead, target)
      while (this.speed.get(me) !== target && !this.dead) {
        const want: Dir = target > this.speed.get(me)! ? 'up' : 'down'
        this.set({ hint: `Their speed changed! Match it: ${want === 'up' ? '↑ faster' : '↓ slower'}.` })
        const k = await this.nextKey()
        if (k === want) this.speed.set(me, this.speed.get(me)! + (want === 'up' ? 1 : -1))
        else if (k === 'up' || k === 'down') this.toast('Look at their feet: count the dots.')
      }
      groove.blip(undefined, 1500)
      this.toast('Matched!')
    }
    this.speed.clear()
  }

  // Week 4: hands high means pass under, low means pass beside.
  async lead4() {
    const done = new Set<string>()
    while (done.size < 2 && !this.dead) {
      const left = !done.has('left')
      this.set({ hint: `${left ? 'Right Side Under' : 'Left Side Under'}: ${left ? '←' : '→'} on a BOOM to step off, then A to raise the hands.` })
      const k = (await this.onBoom(['left', 'right'])) as Dir
      // Move first, then raise the hands while your partner comes through.
      await this.walk(this.player, [k])
      this.player.dir = 'up'
      this.set({ hint: 'Now raise the hands: A!' })
      let high = false
      this.keyHandler = (x) => {
        if (x !== 'A') return
        high = true
        this.armHigh = true
        this.set({ hint: '' })
      }
      await this.untilBoom()
      this.keyHandler = null
      this.set({ hint: '' })
      await this.pass(k, high, true)
      if (high) {
        done.add(k)
        await this.say(k === 'left' ? 'Right Side Under!' : 'Left Side Under!')
      } else await this.say('Hands stayed low, so they passed beside you. After you step off, press A to raise the hands.')
      await this.reset()
    }
  }
  async follow4() {
    for (const [side, high] of [
      ['left', true],
      ['right', false],
      ['right', true],
    ] as [Dir, boolean][]) {
      this.set({ hint: 'Watch the joined hands.' })
      await this.untilBoom()
      await this.walk(this.partner, [side])
      this.partner.dir = 'up'
      await this.wait(350)
      this.armHigh = high
      this.set({ hint: high ? 'They stepped off and raised the hands!' : 'They stepped off. Hands stayed low.' })
      let turn = false
      for (;;) {
        const k = await this.nextKey()
        if (k === 'A') {
          if (high) {
            turn = true
            this.toast('Ready to turn under. Now go: ↓')
          } else this.toast('Hands are low: just pass beside them with ↓.')
        } else if (k === 'down') {
          if (high && !turn) this.toast('Hands are high: press A to turn under first.')
          else break
        }
      }
      this.spinning = turn ? this.player : null
      this.step(this.player, 'down')
      await this.travel(this.player, 'down', 2)
      this.spinning = null
      this.player.dir = 'up'
      await this.walk(this.partner, [side === 'left' ? 'right' : 'left'])
      this.partner.dir = 'down'
      await this.say(high ? (side === 'left' ? 'Right Side Under!' : 'Left Side Under!') : 'Left Side Pass, beside the hands.')
      await this.reset()
    }
  }

  /** Let the space between you grow, then settle. */
  async stretch(lead: Actor, fol: Actor) {
    if (this.isLeader) {
      this.set({ hint: 'Press ↓ on a BOOM to stretch away.' })
      await this.onBoom(['down'])
      this.step(lead, 'down')
      await this.walk(fol, ['up'])
      lead.dir = 'up'
    } else {
      await this.untilBoom()
      this.step(lead, 'down')
      await this.until(() => lead.t >= 1)
      lead.dir = 'up'
      await this.travel(fol, 'up', 1)
    }
    fol.dir = 'down'
    this.set({ hint: '' })
    this.toast('Stretched apart. Settle.')
    await this.wait(900)
  }

  faceEachOther() {
    const p = this.player
    const q = this.partner
    const dx = q.x - p.x
    const dy = q.y - p.y
    p.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'
    q.dir = dx > 0 ? 'left' : dx < 0 ? 'right' : dy > 0 ? 'up' : 'down'
  }
}

const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }

export function DanceGame({ step, bpm, onDone, onMoment }: StepProps<'social'> & { onMoment?: (i: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [ui, setUi] = useState<Ui>(EMPTY_UI)
  useStopGrooveOnUnmount()
  useWakeLock(!ui.title)
  // Tell the page which of the seven moments is on screen.
  const moment = /^(\d)\/7/.exec(ui.banner)?.[1]
  useEffect(() => {
    if (moment) onMoment?.(Number(moment) - 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment])

  useEffect(() => {
    const g = new Game(canvas.current!, step.role === 'leader', step.week, setUi)
    game.current = g
    let alive = true
    void g.run(step.week, step.moments, bpm).then(() => {
      if (alive && !g.dead) {
        groove.stop()
        onDone(1)
      }
    })
    const down = (e: KeyboardEvent) => {
      if (KEYS[e.key]) {
        e.preventDefault()
        g.press(KEYS[e.key])
      } else if (e.key === 'x' || e.key === 'Backspace') {
        e.preventDefault()
        if (!e.repeat) g.pressB()
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z') {
        e.preventDefault()
        if (!e.repeat) g.pressA()
      }
    }
    const up = (e: KeyboardEvent) => KEYS[e.key] && g.release(KEYS[e.key])
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      alive = false
      g.destroy()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const g = () => game.current
  const pad = (d: Dir) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      g()?.press(d)
    },
    onPointerUp: () => g()?.release(d),
    onPointerLeave: () => g()?.release(d),
    onPointerCancel: () => g()?.release(d),
  })
  const a = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      g()?.pressA()
    },
  }

  return (
    <div className="gba">
      <div className="gba-screen">
        <canvas ref={canvas} width={W} height={H} aria-label="A pixel-art dance hall" />
        {ui.banner && <div className="gb-banner">{ui.banner}</div>}
        {ui.toast && <div className="gb-toast">{ui.toast}</div>}
        {ui.hint && !ui.text && !ui.menu && <div className={`gb-hint ${ui.hintLow ? 'low' : ''}`}>{ui.hint}</div>}
        {ui.text && (
          <div className="gb-box" {...a} aria-live="polite">
            {ui.text}
            {ui.more && <span className="gb-arrow">▼</span>}
          </div>
        )}
        {ui.menu && (
          <ul className="gb-menu" role="listbox">
            {ui.menu.map((o, i) => (
              <li key={o} role="option" aria-selected={ui.cursor === i} onPointerDown={() => g()?.pick(i)}>
                <span>{ui.cursor === i ? '▶' : ''}</span>
                {o}
              </li>
            ))}
          </ul>
        )}
        {ui.title && (
          <div className="gb-title" {...a}>
            <b>BOOGIE BUDDY</b>
            <span>
              Week {step.week} · {WEEKS[step.week - 1].title}
            </span>
            <span className="gb-blurb">{WEEKS[step.week - 1].game}</span>
            <i>PRESS A</i>
          </div>
        )}
        {ui.end && (
          <div className="gb-title" {...a}>
            <b>DANCE COMPLETE!</b>
            <span>★ ★ ★</span>
            <i>PRESS A TO FINISH WEEK {step.week}</i>
          </div>
        )}
      </div>
      {ui.end && (
        <button className="btn primary big gb-finish" onClick={() => g()?.pressA()}>
          Finish week {step.week}
        </button>
      )}
      <div className="gba-controls" hidden={ui.end}>
        <div className="dpad" aria-label="Direction pad">
          <button className="up" aria-label="Up" {...pad('up')} />
          <button className="left" aria-label="Left" {...pad('left')} />
          <button className="right" aria-label="Right" {...pad('right')} />
          <button className="down" aria-label="Down" {...pad('down')} />
          <i />
        </div>
        <div className="ab">
          <button className="b" aria-label="B" onPointerDown={(e) => {
            e.preventDefault()
            g()?.pressB()
          }}>
            B
          </button>
          <button className="a" aria-label="A" {...a}>
            A
          </button>
        </div>
      </div>
      {!ui.end && <p className="gba-help">Arrows to move. A to talk and continue. Follow the hint at the top.</p>}
    </div>
  )
}
