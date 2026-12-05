// The end-of-week social dance as a little top-down pixel RPG.
// 240x160 pixels, 16px tiles, grid movement, text boxes and menus.
// Everything is drawn in code: no image files, no copied characters.
//
// The script walks through the seven moments of a social dance. Each one
// shows that week's prompt in a text box and, where it fits, asks the player
// to do the thing: talk to someone, walk out, find a free slot, keep time.
import { useEffect, useRef, useState } from 'react'
import { groove } from '../audio/engine'
import { useStopGrooveOnUnmount, useWakeLock } from '../components/hooks'
import type { StepProps } from './basic'

const T = 16
const COLS = 15
const ROWS = 10
const W = T * COLS
const H = T * ROWS
const STEP_MS = 170
const CPS = 48 // typewriter speed, characters per second

type Dir = 'up' | 'down' | 'left' | 'right'
const DXY: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

// W wall, D DJ booth, c carpet (waiting area), B bench, F floor, d door
const MAP = [
  'WWWWWWWWWWWWWWW',
  'WWWWWWWDDDWWWWW',
  'cccFFFFFFFFFFFF',
  'BccFFFFFFFFFFFF',
  'BccFFFFFFFFFFFF',
  'cccFFFFFFFFFFFF',
  'BccFFFFFFFFFFFF',
  'BccFFFFFFFFFFFF',
  'cccFFFFFFFFFFFF',
  'WdWWWWWWWWWWWWW',
]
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
}

const LEAD: Pal = { skin: '#f1c27d', hair: '#3a2418', shirt: '#ff7a66', pants: '#2b2d5c' }
const FOLLOW: Pal = { skin: '#c68642', hair: '#1d1a2e', shirt: '#3fd6c4', pants: '#3b2a4a' }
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
function drawRoom(): HTMLCanvasElement {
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
  for (const lx of LANES) {
    c.fillStyle = 'rgba(255,255,255,0.07)'
    c.fillRect(lx * T, 2 * T, T, 7 * T)
    c.fillStyle = 'rgba(255,255,255,0.18)'
    for (let yy = 2 * T; yy < 9 * T; yy += 4) {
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
  for (const s of text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [text]) {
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
  toast: string
}
const EMPTY_UI: Ui = { title: true, end: false, banner: '', text: '', more: false, menu: null, cursor: 0, hint: '', toast: '' }

class Game {
  ctx: CanvasRenderingContext2D
  room = drawRoom()
  player: Actor
  partner: Actor
  npcs: Actor[]
  dj = actor(8, 0, 'down', NPCS[0])
  following = false
  holding = false
  showBang = true
  goalLane = false
  fade = 0
  held: Dir | null = null
  dead = false
  ui: Ui = { ...EMPTY_UI }
  push: (ui: Ui) => void
  private aWaiters: (() => void)[] = []
  private frameWaiters: { test: () => boolean; done: () => void }[] = []
  private dialog: { pages: string[]; page: number; shown: number; done: () => void } | null = null
  private menuDone: ((i: number) => void) | null = null
  private last = performance.now()
  private toastUntil = 0
  private raf = 0
  private lastBonk = 0
  readonly isLeader: boolean

  constructor(canvas: HTMLCanvasElement, isLeader: boolean, push: (ui: Ui) => void) {
    this.ctx = canvas.getContext('2d')!
    this.isLeader = isLeader
    this.push = push
    this.player = actor(1, 5, 'up', isLeader ? LEAD : FOLLOW)
    this.partner = actor(1, 2, 'down', isLeader ? FOLLOW : LEAD)
    this.npcs = [actor(0, 3, 'right', NPCS[1], true), actor(0, 7, 'right', NPCS[2], true), actor(2, 8, 'up', NPCS[3])]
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
  }
  release(d?: Dir) {
    if (!d || this.held === d) this.held = null
  }

  // ---- world
  blocked(x: number, y: number, who: Actor): 'wall' | 'slot' | 'person' | null {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'wall'
    const k = MAP[y][x]
    if (k !== 'F' && k !== 'c') return 'wall'
    if (BUSY.includes(x) && y >= LANE_TOP && y <= LANE_BOT) return 'slot'
    for (const a of [this.player, this.partner, ...this.npcs]) if (a !== who && a.x === x && a.y === y) return 'person'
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
    const ready = this.frameWaiters.filter((w) => w.test())
    if (ready.length) {
      this.frameWaiters = this.frameWaiters.filter((w) => !ready.includes(w))
      ready.forEach((w) => w.done())
    }
    this.draw(now)
    // Lets automated checks see where the player stands.
    this.ctx.canvas.dataset.player = `${this.player.x},${this.player.y}`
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
    BUSY.forEach((lx, n) => {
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
    for (const a of [this.player, this.partner, ...this.npcs]) {
      const ax = px(a)
      const ay = py(a)
      const frame = a.t < 1 ? (a.steps % 2 ? 1 : 2) : 0
      sprites.push({ y: ay, f: () => drawPerson(c, ax, ay - 2, a.dir, frame, a.pal, a.sit) })
    }
    sprites.sort((s1, s2) => s1.y - s2.y).forEach((s) => s.f())
    if (this.holding) this.arm(px(this.player) + 8, py(this.player) + 7, px(this.partner) + 8, py(this.partner) + 7)
    // DJ behind the booth
    drawPerson(c, 8 * T, T - 8 + (beat % 2 ? -1 : 0), 'down', 0, NPCS[0])
    drawBooth(c, beat)
    // "!" over the person you can ask
    if (this.showBang) {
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
    const b = (i: number) => this.set({ banner: `${i + 1}/7 ${moments[i].name}` })
    const p = this.player
    const q = this.partner
    await this.nextA()
    groove.start(bpm)
    this.set({ title: false })
    if (this.dead) return

    // 1. Waiting at the edge of the floor
    b(0)
    await this.say(moments[0].line)

    // 2. Asking, or being asked
    b(1)
    await this.say(moments[1].line)
    if (this.isLeader) {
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
        await this.say(i === 1 ? 'PARTNER: Whoa! Ask me first?' : 'PARTNER: …? (They have no idea you want to dance.)')
      }
      this.showBang = false
      await this.say('PARTNER: I’d love to!')
    } else {
      this.showBang = false
      await this.walk(q, ['down', 'down'])
      this.faceEachOther()
      for (;;) {
        await this.say('LEADER: Hi! Would you like to dance?')
        const i = await this.choose(['“Yes, I’d love to!”', '“No, thank you.”'])
        if (i === 0) break
        await this.say('LEADER: No worries! Enjoy your night.')
        await this.say('A kind no is always fine, and you never owe a reason. Let’s say yes this time so you can practise.')
      }
      await this.say('LEADER: Great, let’s go!')
    }

    // 3. Walking out together
    b(2)
    await this.say(moments[2].line)
    this.following = true
    this.set({ hint: 'Walk onto the wooden dance floor. Your partner follows.' })
    this.free = true
    await this.until(() => p.t >= 1 && MAP[p.y][p.x] === 'F')
    this.free = false
    this.held = null
    this.set({ hint: '' })

    // 4. Finding a spot
    b(3)
    await this.say(moments[3].line)
    this.goalLane = true
    this.set({ hint: 'Find the free slot, the sparkly lane in line with the other couples.' })
    this.free = true
    await this.until(() => p.t >= 1 && q.t >= 1 && p.x === FREE && p.y >= LANE_TOP && p.y <= LANE_BOT)
    this.free = false
    this.held = null
    this.goalLane = false
    this.following = false
    this.set({ hint: '' })
    await this.fadeTo(1)
    const lead = this.isLeader ? p : q
    const fol = this.isLeader ? q : p
    Object.assign(lead, { x: FREE, y: 7, fx: FREE, fy: 7, t: 1, dir: 'up' as Dir })
    Object.assign(fol, { x: FREE, y: 5, fx: FREE, fy: 5, t: 1, dir: 'down' as Dir })
    await this.fadeTo(0)

    // 5. First touch
    b(4)
    this.holding = true
    groove.blip(undefined, 1320)
    await this.say(moments[4].line)

    // 6. First steps together: keep time with the boom
    b(5)
    await this.say(moments[5].line)
    await this.say(this.isLeader ? 'Leaders initiate movement on the down beat. Press A on each BOOM to lead a step.' : 'Your leader initiates movement on the down beat. Press A on each BOOM to go with them.')
    let hits = 0
    let away = false
    this.set({ hint: 'Press A on the BOOM. 3 to go.' })
    while (hits < 3 && !this.dead) {
      await this.nextA()
      const pos = groove.position()
      const nb = Math.round(pos)
      const off = Math.abs(pos - nb) * groove.spb * 1000
      if (nb % 2 === 0 && off < 180) {
        hits++
        groove.blip(undefined, 1500)
        this.step(fol, away ? 'down' : 'up')
        fol.dir = 'down'
        away = !away
        this.set({ hint: hits < 3 ? `Nice! ${3 - hits} to go.` : 'You’re dancing!' })
      } else this.toast(nb % 2 ? 'That was the tick. Wait for the BOOM.' : 'Close! Right on the BOOM.')
    }
    await this.until(() => fol.t >= 1)
    if (away) {
      this.step(fol, 'down')
      fol.dir = 'down'
      await this.until(() => fol.t >= 1)
    }
    this.set({ hint: '' })

    // 7. Stretching away
    b(6)
    this.step(fol, 'up')
    await this.until(() => fol.t >= 1)
    this.step(fol, 'up')
    fol.dir = 'down'
    await this.until(() => fol.t >= 1)
    fol.dir = 'down'
    await this.say(moments[6].line)
    await this.say(`That’s a whole social dance. Week ${week}, done!`)
    this.set({ end: true, banner: '' })
    await this.nextA()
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

export function DanceGame({ step, bpm, onDone }: StepProps<'social'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [ui, setUi] = useState<Ui>(EMPTY_UI)
  useStopGrooveOnUnmount()
  useWakeLock(!ui.title)

  useEffect(() => {
    const g = new Game(canvas.current!, step.role === 'leader', setUi)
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
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'x') {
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
        {ui.hint && !ui.text && !ui.menu && <div className="gb-hint">{ui.hint}</div>}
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
            <span>Social dance · Week {step.week}</span>
            <i>PRESS A</i>
          </div>
        )}
        {ui.end && (
          <div className="gb-title" {...a}>
            <b>DANCE COMPLETE!</b>
            <span>★ ★ ★</span>
            <i>PRESS A</i>
          </div>
        )}
      </div>
      <div className="gba-controls">
        <div className="dpad" aria-label="Direction pad">
          <button className="up" aria-label="Up" {...pad('up')} />
          <button className="left" aria-label="Left" {...pad('left')} />
          <button className="right" aria-label="Right" {...pad('right')} />
          <button className="down" aria-label="Down" {...pad('down')} />
          <i />
        </div>
        <div className="ab">
          <button className="b" aria-label="B" {...a}>
            B
          </button>
          <button className="a" aria-label="A" {...a}>
            A
          </button>
        </div>
      </div>
      <p className="gba-help">Arrows to walk. A to talk and continue.</p>
    </div>
  )
}
