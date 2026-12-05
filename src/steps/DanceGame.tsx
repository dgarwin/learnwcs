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
import { note, provideState, track } from '../analytics/analytics'
import { setGameInput } from '../analytics/setup'
import { useStopGrooveOnUnmount, useWakeLock } from '../components/hooks'
import type { StepProps } from './basic'
import { GAME_ORDER, SEEN_WORDS, STAGES, WEEKS, shuffle } from '../content/curriculum'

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

// The couples next to you dance real six-count patterns, count by count.
// A key is [beat, x, u]: where a foot lands. x is toward the leader's right; u runs along the slot,
// toward the leader's back. Counts land on beats 1, 2, 3 & 4, 5 & 6; the start is the end of the last pattern.
type Key6 = [number, number, number]
interface Shape {
  lead: Key6[]
  fol: Key6[]
  /** Beats where the leader and the follower turn to face the other way. */
  leadTurn?: number
  folTurn?: number
  /** Which way the follower turns: 1 counterclockwise (to her left), -1 clockwise. */
  folRot?: 1 | -1
  /** Beats the joined hands are up, and the follower spins. */
  high?: [number, number]
  spin?: [number, number]
}
// Where each dancer ends a pattern: the anchor's last step (6) is the biggest, stretching the connection.
const L0 = 0.5
const F0 = -1.5
const mx = (k: Key6[]): Key6[] => k.map(([t, x, u]) => [t, -x, u])
const passLead: Key6[] = [[0, 0, L0], [1, 0.35, 1.25], [2, 0.6, 0.85], [3, 0.45, 0.5], [3.5, 0.25, 0.15], [4, 0, -0.25], [5, 0, -0.55], [5.5, 0, -0.5], [6, 0, -L0]]
const passFol: Key6[] = [[0, 0, F0], [1, 0, -0.8], [2, 0, -0.2], [3, 0, 0.6], [3.5, 0, 0.9], [4, 0, 1.25], [5, 0, 1.6], [5.5, 0, 1.55], [6, 0, -F0]]
// Underarm turns: the leader stays closer in, stepping in place on 2 under the raised hands.
const underLead: Key6[] = [[0, 0, L0], [1, 0.2, 1.2], [2, 0.35, 0.85], [3, 0.3, 0.45], [3.5, 0.15, 0.1], [4, 0, -0.25], [5, 0, -0.55], [5.5, 0, -0.5], [6, 0, -L0]]
const underFol: Key6[] = [[0, 0, F0], [1, 0, -0.8], [2, -0.15, -0.2], [3, -0.15, 0.6], [3.5, 0, 0.9], [4, 0, 1.25], [5, 0, 1.6], [5.5, 0, 1.55], [6, 0, -F0]]
/** Six even steps along the slot, starting at u. dir 1 goes toward the leader's back. */
const walk = (u: number, dir: number): Key6[] => [0, 1, 2, 3, 4, 5, 6].map((t) => [t, 0, u + (dir * t) / 6])
const SHAPES: Record<string, Shape> = {
  SP: {
    // Leader: back on 1, slightly further back on 2, triple coming forward, then the anchor.
    lead: [[0, 0, L0], [1, 0, 1.2], [2, 0, 1.28], [3, 0, 1.0], [3.5, 0, 0.75], [4, 0, 0.4], [5, 0, 0.46], [5.5, 0, 0.38], [6, 0, L0]],
    fol: [[0, 0, F0], [1, 0, -0.85], [2, 0, -0.2], [3, 0, -0.05], [3.5, 0, -0.3], [4, 0, -0.85], [5, 0, -1.35], [5.5, 0, -1.25], [6, 0, F0]],
  },
  LSP: { lead: passLead, fol: passFol, leadTurn: 3.5, folTurn: 3.25, folRot: 1 },
  RSP: { lead: mx(passLead), fol: mx(passFol), leadTurn: 3.5, folTurn: 3.25, folRot: -1 },
  LSU: { lead: underLead, fol: underFol, leadTurn: 3.5, folTurn: 3.6, high: [0.6, 4], spin: [2, 3.6], folRot: -1 },
  RSU: { lead: mx(underLead), fol: mx(underFol), leadTurn: 3.5, folTurn: 3.6, high: [0.6, 4], spin: [2, 3.6], folRot: 1 },
  // Part 1: no patterns yet. The couple walks up and down the slot together, one step a beat, always the same distance apart.
  back: { lead: walk(L0, 1), fol: walk(F0, 1) },
  fwd: { lead: walk(L0 + 1, -1), fol: walk(F0 + 1, -1) },
}
// One couple mixes everything it knows this week; the other repeats one pattern.
const MIXES: string[][] = [
  ['back', 'fwd'],
  ['LSP', 'SP', 'RSP', 'SP'],
  ['LSP', 'SP', 'RSP', 'SP'],
  ['LSP', 'SP', 'RSP', 'LSU', 'SP', 'RSU'],
]
const REPEATS: string[][] = [['back', 'fwd'], ['LSP'], ['SP'], ['LSU']]
const swaps = (name: string) => !!SHAPES[name].leadTurn
/** Where a dancer is at beat `t`, gliding between landings. `n` counts the steps taken. */
function at6(keys: Key6[], t: number): { x: number; u: number; n: number; half: boolean } {
  let i = 0
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
  // The quick steps of each triple: 3 and its &, 5 and its &. They light teal; 1, 2, 4 and 6 light gold.
  const half = [3, 3.5, 5, 5.5].includes(keys[i][0])
  if (i >= keys.length - 1) return { x: keys[i][1], u: keys[i][2], n: i, half }
  const [t0, x0, u0] = keys[i]
  const [t1, x1, u1] = keys[i + 1]
  const k = ease((t - t0) / (t1 - t0))
  return { x: x0 + (x1 - x0) * k, u: u0 + (u1 - u0) * k, n: i, half }
}
/**
 * Steps start on their count: at each key's time the dancer starts moving to that key's spot, quickly at
 * first, and its foot takes the weight at that same moment. `from` is where the step before key 0 began
 * (the last pattern's 5&), already in this pattern's frame.
 */
const quick = (k: Key6) => [3, 3.5, 5, 5.5].includes(k[0])
/** Part 2 dances the patterns without triples: one step on each count, no &s. */
const noTriples = (keys: Key6[]): Key6[] => keys.filter((k) => k[0] % 1 === 0)
/** Where step i really lands: quick steps (3, &, 5, &) travel a short way; the slow step after them covers the rest. */
function spot6(keys: Key6[], i: number, from: [number, number]): [number, number] {
  if (i < 0) return from
  const k = keys[i]
  if (!quick(k) || !keys.some((q) => q[0] === 3.5)) return [k[1], k[2]]
  const [px, pu] = spot6(keys, i - 1, from)
  return [px + (k[1] - px) * 0.35, pu + (k[2] - pu) * 0.35]
}
function step6(keys: Key6[], t: number, from: [number, number]): { x: number; u: number; n: number; half: boolean } {
  const spot = (i: number) => spot6(keys, i, from)
  let i = 0
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
  const [x0, u0] = spot(i - 1)
  const [x1, u1] = spot(i)
  const ti = keys[i][0]
  const dur = (keys[i + 1]?.[0] ?? 6) - ti
  const x = Math.min(1, Math.max(0, (t - ti) / dur))
  const k = 1 - (1 - x) * (1 - x)
  // The foot lights a hair before the body moves onto it.
  let n = i
  while (n < keys.length - 1 && keys[n + 1][0] <= t + 0.08) n++
  return { x: x0 + (x1 - x0) * k, u: u0 + (u1 - u0) * k, n: n % (keys.length - 1), half: quick(keys[n]) && keys.some((q) => q[0] === 3.5) }
}
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : (1 - Math.cos(x * Math.PI)) / 2)
const SLOT_MID = 5.1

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

/** A hood up and a face in shadow. */
const HOOD: Pal = { skin: '#3d3438', hair: '#1f1b26', shirt: '#1f1b26', pants: '#141018' }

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
  /** Tracked input: set by the component, so every press is recorded before it is applied. */
  input: (kind: string, arg?: unknown, via?: string) => void = () => {}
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
  isLeader: boolean
  /** Set when you have not picked a role yet: the game asks, then reports your answer. */
  askRole: ((leader: boolean) => void) | null = null

  constructor(canvas: HTMLCanvasElement, isLeader: boolean, week: number, push: (ui: Ui) => void) {
    this.ctx = canvas.getContext('2d')!
    this.isLeader = isLeader
    this.push = push
    // The part's game: Parts 1 and 2 share the fundamentals game, Parts 3 to 5 have one each.
    this.part = week
    this.week = WEEKS[week - 1].as
    const side = SIDES[(this.week - 1) % 4]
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
    // If the music restarts (say, after the phone locks), aim for the next boom of the new run.
    let run = groove.run
    let target = Math.floor(groove.position() / 2) * 2 + 2
    return this.until(() => {
      if (!groove.playing) return false
      if (groove.run !== run) {
        run = groove.run
        target = Math.floor(groove.position() / 2) * 2 + 2
      }
      return groove.position() >= target
    })
  }
  /** Resolves on the next beat, boom or tick. */
  nextBeat() {
    let run = groove.run
    let target = Math.floor(groove.position()) + 1
    return this.until(() => {
      if (!groove.playing) return false
      if (groove.run !== run) {
        run = groove.run
        target = Math.floor(groove.position()) + 1
      }
      return groove.position() >= target
    })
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

  /** Everything about the game right now, for analytics. Small on purpose: the script's progress shows in the UI. */
  state() {
    const d = this.dialog
    const at = (a: Actor) => ({ x: a.x, y: a.y, dir: a.dir, steps: a.steps })
    return {
      part: this.part,
      week: this.week,
      leader: this.isLeader,
      stage: this.ui.banner,
      title: this.ui.title,
      end: this.ui.end,
      text: d ? d.pages[d.page].slice(0, 120) : '',
      page: d ? `${d.page + 1}/${d.pages.length}` : '',
      typed: d ? d.shown >= d.pages[d.page].length : true,
      menu: this.ui.menu,
      cursor: this.ui.cursor,
      hint: this.ui.hint,
      toast: this.ui.toast,
      player: at(this.player),
      partner: at(this.partner),
      held: this.held,
      free: this.free,
      following: this.following,
      holding: this.holding,
      armsUp: this.armsUp,
    }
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
    if (this.musicBpm && !groove.playing && !document.hidden) groove.start(this.musicBpm)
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
    const low = this.player.y <= 3 || ((this.showBang || !this.solo) && this.partner.y <= 3)
    if (low !== this.ui.hintLow) this.set({ hintLow: low })
    const ready = this.frameWaiters.filter((w) => w.test())
    if (ready.length) {
      this.frameWaiters = this.frameWaiters.filter((w) => !ready.includes(w))
      ready.forEach((w) => w.done())
    }
    this.draw(now)
    this.drawBeat()
    // Lets automated checks see where the player stands.
    this.ctx.canvas.dataset.player = `${this.player.x},${this.player.y}`
    this.ctx.canvas.dataset.partner = `${this.partner.x},${this.partner.y}`
    this.ctx.canvas.dataset.beat = groove.playing ? groove.position().toFixed(3) : ''
    this.raf = requestAnimationFrame(this.loop)
  }

  free = false
  /** Set once the music starts, so it can come back if the phone pauses it. */
  musicBpm = 0
  /** On during anything played to the beat: the BOOM / TICK badge lights up in time, for anyone who cannot hear it. */
  beatCue = false
  beatEl: HTMLElement | null = null
  private beatShown = ''
  /** Light BOOM on down beats and TICK on up beats, for the first part of each beat. */
  private drawBeat() {
    const el = this.beatEl
    if (!el) return
    let on = ''
    if (this.beatCue && groove.playing) {
      const pos = groove.position()
      const beat = Math.floor(pos)
      on = pos < 0 ? 'idle' : pos - beat < 0.4 ? (beat % 2 === 0 ? 'boom' : 'tick') : 'idle'
    }
    if (on === this.beatShown) return
    this.beatShown = on
    el.hidden = !on
    el.dataset.on = on
  }
  /** Which game is playing (see Week.as). Behaviour keys off this; `part` is what the player sees. */
  week = 1
  part = 1
  /** Which way a turning follower spins: 1 to their left (Right Side Pass), -1 to their right (Passing Tuck). */
  spinRot: 1 | -1 = -1
  /** Week 4's solo drill: your arms above your head. */
  armsUp = false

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
    // other couples dancing West Coast Swing in their slots, in time with the music
    const sprites: { y: number; f: () => void }[] = []
    this.lanes().forEach((lx) => {
      const n = BUSY.indexOf(lx)
      const wk = (this.week - 1) % 4
      // The far-right couple, the one you watch while the room is empty, mixes it up.
      const seq = lx === 12 ? MIXES[wk] : REPEATS[wk]
      // From week 3, footwork is on show: two little lights under each dancer show which foot has the weight.
      const steps = this.week >= 3
      // Count 1 lands on a BOOM.
      const ph = pos + 1 + n * 2
      const k = Math.max(0, Math.floor(ph / 6))
      const t = ph - k * 6
      const name = seq[k % seq.length]
      const sh = SHAPES[name]
      // A pass swaps the two ends of the slot, so count the passes danced so far.
      const perLoop = seq.filter(swaps).length
      const flipAt = (kk: number) => (Math.floor(kk / seq.length) * perLoop + seq.slice(0, kk % seq.length).filter(swaps).length) % 2 === 1
      const flip = flipAt(k)
      const sgn = flip ? -1 : 1
      // Patterns (from week 2) step on their counts; week 1 just glides between spots.
      const stepped = this.week >= 2
      const prev = SHAPES[seq[(k + seq.length - 1) % seq.length]]
      const same = !k || flipAt(k - 1) === flip ? 1 : -1
      // Where the last pattern's final quick step (5&) really landed, in this pattern's frame.
      const from = (keys: Key6[]): [number, number] => {
        const [x, u] = spot6(keys, keys.length - 2, [0, 0])
        return [x * same, u * same]
      }
      const trip = (keys: Key6[]) => (this.week >= 3 ? keys : noTriples(keys))
      const L = stepped ? step6(trip(sh.lead), t, from(trip(prev.lead))) : at6(sh.lead, t)
      const F = stepped ? step6(trip(sh.fol), t, from(trip(prev.fol))) : at6(sh.fol, t)
      const lhop = 0
      const fhop = 0
      const toX = (x: number) => (lx + sgn * x) * T
      const toY = (u: number) => (SLOT_MID + sgn * u) * T - 8
      const lead = { x: toX(L.x), y: toY(L.u) }
      const fol = { x: toX(F.x), y: toY(F.u) }
      const turnedL = sh.leadTurn !== undefined && t >= sh.leadTurn
      const turnedF = sh.folTurn !== undefined && t >= sh.folTurn
      // Out of the slot on a pass, the leader is a quarter turn round, side-on to it.
      const sideOn = sh.leadTurn !== undefined && t >= 1.6 && t < sh.leadTurn
      const offRight = (sh.lead[2]?.[1] ?? 0) > 0 !== flip
      const ldir: Dir = sideOn ? (offRight ? 'left' : 'right') : flip !== turnedL ? 'down' : 'up'
      // The follower's half turn: facing down the slot, then side-on, then back up it.
      // Under the arch it is slower and more obvious; on a pass it is quick, on 3&.
      const turnFrom = sh.spin ? sh.spin[0] : 2.8
      const turning = sh.folRot !== undefined && t >= turnFrom && t < sh.folTurn!
      const sideF: Dir = (sh.folRot === 1) !== flip ? 'right' : 'left'
      const fdir: Dir = turning ? sideF : flip !== turnedF ? 'up' : 'down'
      const high = sh.high && t >= sh.high[0] && t < sh.high[1]
      // Legs change on every landing when the steps are on show; otherwise once a beat.
      // Which foot has the weight: leaders step left on 1, followers right; then they alternate.
      // The lit box is the real foot: on screen, a dancer facing up shows their left foot on the left;
      // facing down, on the right. Each box's outline says which foot it is: black left, grey right.
      const leadUp = flip === turnedL
      const folUp = flip !== turnedF
      const leftFoot = (n: number) => n % 2 === 1
      const litL = leadUp ? leftFoot(L.n) : !leftFoot(L.n)
      const litF = folUp ? !leftFoot(F.n) : leftFoot(F.n)
      // The free leg lifts; the lit box is the foot with the weight.
      const lf = steps ? (litL ? 2 : 1) : beat % 2 ? 2 : 1
      const ff = steps ? (litF ? 2 : 1) : beat % 2 ? 1 : 2
      const bob = steps ? 0 : beat % 2 ? -1 : 0
      const pl = n ? NPCS[0] : NPCS[3]
      const pf = n ? NPCS[2] : NPCS[1]
      sprites.push({ y: fol.y, f: () => drawPerson(c, fol.x, fol.y + bob + fhop, fdir, ff, pf) })
      sprites.push({ y: lead.y, f: () => drawPerson(c, lead.x, lead.y + bob + lhop, ldir, lf, pl) })
      // Count 1 kicks up a little dust at both dancers' feet, so the step out on 1 stands out.
      if (stepped && t >= 1 && t < 1.5)
        for (const who of [lead, fol])
          sprites.push({
            y: who.y - 0.5,
            f: () => {
              const k = (t - 1) / 0.5
              const fx = Math.round(who.x) + 7
              const fy = Math.round(who.y) + 17
              const r = Math.round(3 + k * 6)
              c.globalAlpha = 1 - k
              c.fillStyle = '#e8dcc0'
              for (const [dx, dy] of [[-r, 0], [r, 0], [-r + 2, -2], [r - 2, -2], [-Math.round(r / 2), 1], [Math.round(r / 2), 1]]) c.fillRect(fx + dx, fy + dy, 2, 2)
              c.globalAlpha = 1
            },
          })
      if (steps)
        // Every step changes feet: leaders go left, right, left, right…; followers mirror them.
        // Step n of a pattern is count 1, 2, 3, &, 4, 5, &, 6 for n = 1…8 (0 is the last pattern's 6).
        // The lit box simply swaps sides on every step, even through turns, so each step reads as a change
        // of foot. The partners mirror each other, so the same side lights for both.
        for (const [who, at, screenLeft, up] of [
          [lead, L, litL, leadUp],
          [fol, F, litF, folUp],
        ] as [{ x: number; y: number }, { n: number; half: boolean }, boolean, boolean][]) {
          sprites.push({
            y: 999,
            f: () => {
              const fx = Math.round(who.x)
              const fy = Math.round(who.y) + 16
              for (const [i, ox] of [4, 9].entries()) {
                // Screen-left box is the left foot when facing up, the right foot when facing down.
                const isLeftFoot = (i === 0) === up
                c.fillStyle = isLeftFoot ? '#141018' : '#9a94a8'
                c.fillRect(fx + ox - 1, fy - 1, 4, 4)
                // Teal for the quick steps of a triple (3, &, 5, &), gold for the rest.
                c.fillStyle = (i === 0) === screenLeft ? (at.half ? '#3fd6c4' : '#ffc94a') : '#3a3350'
                c.fillRect(fx + ox, fy, 2, 2)
              }
            },
          })
        }
      sprites.push({
        y: -1,
        f: () => {
          const x1 = fol.x + 8
          const y1 = fol.y + 8 + bob + fhop
          const x2 = lead.x + 8
          const y2 = lead.y + 8 + bob + lhop
          if (high) {
            const top = Math.min(y1, y2) - 12
            this.arm(x1, y1, (x1 + x2) / 2, top)
            this.arm((x1 + x2) / 2, top, x2, y2)
          } else this.arm(x1, y1, x2, y2)
        },
      })
    })
    for (const a of this.people()) {
      const ax = px(a)
      const ay = py(a)
      const sp = this.speed.get(a)
      const frame = a.t < 1 ? (a.steps % 2 ? 1 : 2) : sp ? (Math.floor((pos * sp) / 2) % 2 ? 1 : 2) : 0
      const lift = a.liftUntil && now < a.liftUntil ? (a.lift ?? 0) : 0
      const dir = this.spinning === a ? ((this.spinRot === 1 ? ['down', 'right', 'up', 'left'] : ['down', 'left', 'up', 'right']) as Dir[])[Math.floor(now / 110) % 4] : a.dir
      sprites.push({ y: ay, f: () => drawPerson(c, ax, ay - 2 + lift, dir, frame, a.pal, a.sit) })
      // A little arrow over your head, so you can find yourself in a busy room.
      if (a === this.player && !this.solo)
        sprites.push({
          y: 998,
          f: () => {
            const mx = Math.round(ax) + 8
            const my = Math.round(ay) - 9 + (Math.floor(now / 400) % 2)
            c.fillStyle = '#141018'
            c.fillRect(mx - 4, my - 1, 9, 4)
            c.fillRect(mx - 2, my + 3, 5, 2)
            c.fillStyle = '#fff6c4'
            c.fillRect(mx - 3, my, 7, 2)
            c.fillRect(mx - 1, my + 2, 3, 2)
          },
        })
      if (a === this.player && this.armsUp)
        sprites.push({
          y: ay + 0.1,
          f: () => {
            const yy = Math.round(ay - 2 + lift)
            for (const xx of [Math.round(ax) + 2, Math.round(ax) + 12]) {
              c.fillStyle = '#141018'
              c.fillRect(xx - 1, yy - 4, 3, 13)
              c.fillStyle = a.pal.skin
              c.fillRect(xx, yy - 3, 1, 11)
            }
          },
        })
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
  async run(part: number, moments: { name: string; line: string }[], bpm: number) {
    const wk = WEEKS[part - 1]
    const week = wk.as
    // Moments follow GAME_ORDER: the three solo stages, then the four partnered ones.
    // Each opens with any new words it needs, defined right there in the game.
    const b = async (stage: number) => {
      this.set({ banner: STAGES[stage].name })
      for (const t of wk.terms.filter((t) => (t.game ?? t.at[0]) === stage)) await this.say(`${t.pattern ? 'NEW PATTERN' : 'NEW WORD'} · ${t.term}: ${t.def}`)
    }
    const p = this.player
    const q = this.partner
    await this.nextA()
    this.set({ title: false })
    if (this.dead) return
    // The music starts the moment you press A, and plays for the whole part.
    groove.start(bpm)
    this.musicBpm = bpm
    if (this.askRole) {
      await this.say('Welcome to 8 Bit WCS! Anyone can dance either role.')
      await this.say('Leaders suggest where the two of you go. Followers carry the movement through. Which will you dance?')
      const leader = (await this.choose(['Lead', 'Follow'])) === 0
      this.isLeader = leader
      p.pal = leader ? LEAD : FOLLOW
      q.pal = leader ? FOLLOW : LEAD
      this.askRole(leader)
      this.askRole = null
    }

    q.pal = PARTNERS[week <= 2 ? 0 : 1].pal
    this.showBang = week % 2 === 1

    // Part 2 is the partner half: the room has already filled up.
    if (wk.half === 'partner') {
      this.solo = false
      const [sx, sy, sd] = this.start
      Object.assign(p, { x: sx, y: sy, fx: sx, fy: sy, t: 1, dir: sd })
    } else await this.soloHalf(week, wk, moments, b)
    if (wk.half === 'solo') {
      await this.say(`That’s your warm-up, and Part ${part} done! Next time, the room fills up.`)
      this.set({ end: true, banner: '' })
      await this.nextA()
      return
    }
    if (wk.half !== 'partner') await this.toBench()
    await this.say('The room has filled up. Time to dance with someone!')
    await this.partnerHalf(week, part, moments, b)
  }

  /** Stages 1 to 3, on your own: notice, move on purpose, then dance to the music. */
  async soloHalf(week: number, wk: (typeof WEEKS)[number], moments: { name: string; line: string }[], b: (stage: number) => Promise<void>) {
    const p = this.player
    // 1. Solo Mindfulness: the room is all yours
    await b(0)
    await this.say(moments[0].line)
    await this.say(`One word for how ${wk.yours} feels right now?`)
    const feel = shuffle(wk.feel).slice(0, 4)
    const word = feel[await this.choose(feel)]
    await this.say(`“${word}.” Noticed. That’s all it takes.`)

    // 2. Solo Movement: walk to each glowing spot, on purpose (week 2: go left, right, forward)
    await b(2)
    if (week === 2) {
      await this.say('Go left, go right, then go forward. Move on purpose, one direction at a time.')
      for (const [d, label] of [
        ['left', 'Go left'],
        ['right', 'Go right'],
        ['up', 'Go forward'],
      ] as [Dir, string][]) {
        this.set({ hint: `${label}: hold ${ARROW[d]}.` })
        await this.hold(p, d, 2, `Keep going: ${label.toLowerCase()}.`)
        groove.blip(undefined, 1320)
      }
      this.held = null
      this.set({ hint: '' })
    } else if (week === 4) {
      await this.say('Raise your arms slowly, then lower them. Notice how they feel on the way up and on the way down.')
      for (let i = 3; i > 0; i--) {
        this.set({ hint: `Raise your arms: press ↑. ${i} to go.` })
        while ((await this.nextKey()) !== 'up') this.toast('Press ↑ to raise your arms.')
        this.armsUp = true
        groove.blip(undefined, 1320)
        this.set({ hint: `Lower your arms: press ↓. ${i} to go.` })
        while ((await this.nextKey()) !== 'down') this.toast('Press ↓ to lower your arms.')
        this.armsUp = false
        groove.blip(undefined, 700)
      }
      this.set({ hint: '' })
      await this.say('Up and down, on purpose. Let them hang easy now.')
    } else if (week === 3) {
      await this.say('Step to the music. Hold an arrow and you step slowly, once a beat. Tap it and you step as fast as you tap.')
      this.beatCue = true
      await this.footwork()
      this.beatCue = false
      await this.say('Walks, quads and triples. Your feet choose the speed.')
    } else {
      await this.say(['Walk to each glowing spot, on purpose. Be intentional with your speed.', '', 'Walk to each glowing spot and feel every step land.', 'Walk to each glowing spot with your arms easy by your sides.'][week - 1])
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
    }

    // 3. Solo Dancing: dance to the music
    await b(3)
    if (week === 1) {
      // Boom, tick is taught once, in week 1.
      await this.say('Now listen to the music: boom, tick. Let your body sink on the boom and rise on the tick.')
      await this.say('No sound? Watch the top corner: BOOM and TICK light up in time with the music.')
      await this.sinkRise()
    } else {
      await this.say(week === 2 ? 'Now dance to the music. Dance around the room however you like, and let your torso move with it.' : moments[3].line)
      this.set({ hint: 'Dance around however you like. Press A when you’re done.' })
      this.free = true
      await this.nextA()
      this.free = false
      this.held = null
      this.set({ hint: '' })
    }

  }

  /** Take a seat; the room fills up. */
  async toBench() {
    const p = this.player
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
  }

  /** Stages 4 to 7, with a partner: ask or be asked, walk out, take hands, dance, stretch away. */
  async partnerHalf(week: number, part: number, moments: { name: string; line: string }[], b: (stage: number) => Promise<void>) {
    const p = this.player
    const q = this.partner
    const lead = this.isLeader ? p : q
    const fol = this.isLeader ? q : p
    const { name: who } = PARTNERS[week <= 2 ? 0 : 1]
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
      if (week === 2) await this.stranger()
      while (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1) await this.walk(q, [q.x !== p.x && Math.abs(q.x - p.x) > (q.y === p.y ? 1 : 0) ? (p.x > q.x ? 'right' : 'left') : p.y > q.y ? 'down' : 'up'])
      this.faceEachOther()
      for (;;) {
        await this.say(`${who}: Hi again! I had so much fun with you last time, would you like to dance?`)
        const i = await this.choose(['“Yes, I’d love to!”', '“No, thank you.”'])
        if (i === 0) break
        await this.say(`${who}: No worries! Enjoy your night.`)
        await this.say('A kind no is always fine, and you never owe a reason. Let’s say yes this time so you can practice.')
      }
      await this.say(`${who}: Yay! Let’s go!`)
    }

    if (week === 3) await this.insist('Where are you looking?', ['At them', 'At the floor'], ['', 'The floor will still be there. Look at the person.'])
    if (week === 4)
      await this.insist('Offer your hand:', ['Relaxed arm, open hand', 'Stiff arm, straight out', 'Limp and floppy'], ['', 'Ease off. A relaxed arm feels friendlier.', 'Give it a little tone, like you mean it.'])

    // Walk out and find a slot
    await this.say(moments[2].line)
    this.following = true
    this.set({ hint: 'Walk onto the wooden dance floor. Your partner follows.' })
    this.free = true
    await this.until(() => p.t >= 1 && this.map[p.y][p.x] === 'F')
    this.free = false
    this.held = null
    this.set({ hint: '' })

    await this.say(week === 2 ? moments[3].line : 'Now find a spot with room to dance.')
    if (week === 1) await this.say('NEW WORD · Slot: The long, narrow lane a couple dances in, one after another across the floor.')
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

    // On the floor, before you take hands: pay attention to your partner.
    const focus = WEEKS[part - 1].focus.toLowerCase()
    await this.say(`Look at ${who}. What do you notice about their ${focus}?`)
    await this.choose(shuffle(SEEN_WORDS).slice(0, 4).map((w) => w[0].toUpperCase() + w.slice(1)))
    await this.say('Nice noticing. Describe what you see, not what they should fix.')

    // 5. Partner Movement: take hands
    await b(4)

    this.holding = true
    groove.blip(undefined, 1320)
    await this.say(moments[4].line)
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

    // 6 and 7 are danced to the beat: show it as well as play it.
    this.beatCue = true
    // 6. Partner Dancing: this week's thing
    await b(5)
    await this.say(moments[5].line)
    if (week === 1) await (this.isLeader ? this.lead1() : this.follow1())
    if (week === 2) await (this.isLeader ? this.lead2(who) : this.follow2())
    if (week === 3) await this.footworkPatterns()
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
    this.beatCue = false
    if (week === 3) await this.insist('Still looking at your partner?', ['Yes, eyes up', 'Checking my feet'], ['', 'Eyes up! Your feet are doing fine.'])
    if (week === 4) {
      await this.insist('The song ends.', ['“Thank you!”', 'Walk off without a word'], ['', 'A quick thank you goes a long way.'])
      await this.insist('Before the next dance:', ['Grab my towel', 'Straight on, dripping'], ['', 'Towel off first. Your next partner will notice.'])
    }
    this.holding = false
    await this.say(`That’s a whole social dance. Part ${part}, done!`)
    this.set({ end: true, banner: '' })
    await this.nextA()
  }

  /** Week 2: someone gives you a bad feeling. You can always say no. */
  async stranger() {
    const p = this.player
    const h = actor(1, 8, 'up', HOOD)
    this.npcs.push(h)
    const toward = () => (h.x !== p.x && Math.abs(h.x - p.x) > (h.y === p.y ? 1 : 0) ? (p.x > h.x ? 'right' : 'left') : p.y > h.y ? 'down' : 'up') as Dir
    while (Math.abs(p.x - h.x) + Math.abs(p.y - h.y) > 1 && !this.dead) {
      await this.walk(h, [toward()])
      await this.wait(120)
    }
    h.dir = (p.x > h.x ? 'right' : p.x < h.x ? 'left' : p.y > h.y ? 'down' : 'up') as Dir
    p.dir = ({ right: 'left', left: 'right', up: 'down', down: 'up' } as Record<Dir, Dir>)[h.dir]
    await this.say('A hooded figure shuffles up, much too close…')
    for (;;) {
      await this.say('STRANGER: heyyy… I’ve been watching you all night. You’re dancing with me.')
      const i = await this.choose(['“No, thank you.”', '“Um… okay, I guess.”'])
      if (i === 0) break
      await this.say('Trust that feeling. You never owe anyone a dance. Try a clear “No, thank you.”')
    }
    await this.say('STRANGER: …fine.')
    // Out the way they came, through the door.
    await this.walk(h, Array<Dir>(Math.max(0, 8 - h.y)).fill('down'))
    await this.walk(h, Array<Dir>(Math.max(0, h.x - 1)).fill('left'))
    await this.walk(h, ['down'])
    this.npcs = this.npcs.filter((n) => n !== h)
    await this.say('Well done. A clear no is all it takes. If someone makes you uncomfortable, tell the organizers.')
  }

  /** Puts the couple at the two ends of the free slot, leader at the bottom. */
  async reset(folY = 5) {
    await this.fadeTo(1)
    const lead = this.isLeader ? this.player : this.partner
    const fol = this.isLeader ? this.partner : this.player
    Object.assign(lead, { x: FREE, y: 7, fx: FREE, fy: 7, t: 1, dir: 'up' as Dir })
    Object.assign(fol, { x: FREE, y: folY, fx: FREE, fy: folY, t: 1, dir: 'down' as Dir })
    this.armHigh = false
    this.spinning = null
    await this.fadeTo(0)
  }

  /** Sink on the boom (A), rise on the tick (B), four in a row. */
  async sinkRise() {
    this.beatCue = true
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
        this.toast(!ok ? 'Listen, or watch BOOM and TICK light up, then press.' : boom ? 'That was the BOOM: A to sink.' : 'That was the TICK: B to rise.')
        hint()
      }
    }
    this.set({ hint: '' })
    this.beatCue = false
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
      // Sugar push: the leader takes a step back; the follower travels further, all the way in, then back out.
      this.step(lead, 'down')
      lead.dir = 'up'
      await this.travel(fol, 'down', 2)
      if (fol === this.player) this.set({ hint: 'You came all the way in. Wait for your leader to send you back.' })
      this.sink(lead, 2)
      this.sink(fol, 2)
      await this.untilBoom()
      await this.travel(fol, 'up', 2)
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
  /** Week 2, leading: an impatient partner runs at you. Step aside to let them pass, or stay put for a push. */
  async lead2(who: string) {
    const lead = this.player
    const fol = this.partner
    const names: Record<string, string> = { right: 'Left Side Pass', left: 'Half Whip', stay: 'Sugar Push' }
    const todo = new Set(['right', 'left', 'stay'])
    await this.say(`${who} is an impatient dancer: they keep on moving! Step → and they pass on your left. Step ← and they pass on your right. Stay put for a Sugar Push.`)
    while (todo.size && !this.dead) {
      await this.reset(LANE_TOP)
      const opts = [todo.has('right') && '→ Left Side Pass', todo.has('left') && '← Half Whip', todo.has('stay') && 'stay put: Sugar Push'].filter(Boolean)
      this.set({ hint: `Here comes ${who}! ${opts.join(' · ')}` })
      let choice: Dir | null = null
      this.keyHandler = (k) => {
        if (choice || lead.t < 1 || (k !== 'left' && k !== 'right')) return
        choice = k
        this.step(lead, k)
        lead.dir = 'up'
      }
      await this.nextBeat()
      await this.nextBeat()
      // One tile a beat, until they reach you or you get out of the way.
      while (!this.dead && !choice && fol.y + 1 < lead.y) {
        this.step(fol, 'down')
        await this.nextBeat()
      }
      this.keyHandler = null
      const got: string = choice ?? 'stay'
      if (choice) {
        // They run straight past and the two of you swap ends.
        while (!this.dead && fol.y < 8) {
          if (fol.t >= 1) this.step(fol, 'down')
          await this.until(() => fol.t >= 1)
        }
        fol.dir = 'up'
        await this.walk(lead, [choice === 'left' ? 'right' : 'left'])
        lead.dir = 'down'
      } else {
        this.sink(lead, 2)
        this.sink(fol, 2)
        await this.untilBoom()
        await this.walk(fol, ['up', 'up'])
        fol.dir = 'down'
      }
      this.set({ hint: '' })
      await this.say(`${names[got]}!${todo.has(got) ? '' : ' (You did that one already. Try another!)'}`)
      todo.delete(got)
    }
    await this.reset()
  }
  async follow2() {
    for (const side of shuffle<Dir | null>(['right', 'left', null])) {
      this.set({ hint: 'Watch your leader. Take whichever path they leave open.' })
      await this.untilBoom()
      if (side) {
        this.toast('They stepped out of the slot: the path is open. Keep going!')
        await this.pass(side, false)
        await this.say(side === 'right' ? 'Left Side Pass!' : 'Half Whip!')
      } else {
        this.toast('They stayed in the slot and stepped back: come all the way in, then back out.')
        await this.pass(null, false)
        await this.say('Sugar Push!')
      }
      await this.reset()
    }
  }

  /**
   * Week 3, solo: holding an arrow steps once a beat; each tap is a step of its own.
   * Steps are counted from one BOOM to the next: two is a walk, three a triple, four a quad.
   */
  async footwork() {
    const p = this.player
    const goals: [number, string, string][] = [
      [2, 'Walk, walk', 'hold an arrow, one step on every beat'],
      [4, 'Quad', 'tap an arrow twice on every beat'],
      [3, 'Triple', 'tap on the BOOM, tap halfway, tap on the tick'],
    ]
    const NAMES = ['', 'one step', 'a walk', 'a triple', 'a quad']
    let lastStep = -9
    const counts = new Map<number, number>()
    const stepNow = (d: Dir) => {
      const pos = groove.position()
      lastStep = pos
      if (p.t < 1) p.t = 1
      if (this.blocked(p.x + DXY[d][0], p.y + DXY[d][1], p)) {
        p.dir = d
        p.steps++
        this.sink(p, 1)
      } else this.step(p, d)
      const w = Math.floor(Math.round(pos) / 2)
      counts.set(w, (counts.get(w) ?? 0) + 1)
    }
    this.keyHandler = (k) => {
      if (k === 'up' || k === 'down' || k === 'left' || k === 'right') stepNow(k)
    }
    for (const [want, label, how] of goals) {
      let got = 0
      this.set({ hint: `${label}: ${how}. ${2 - got} to go.` })
      let beatSeen = Math.floor(groove.position())
      let windowSeen = Math.floor((groove.position() + 0.5) / 2)
      counts.clear()
      await this.until(() => {
        if (this.dead) return true
        const pos = groove.position()
        // Holding the arrow takes one step on each beat.
        if (Math.floor(pos) !== beatSeen) {
          beatSeen = Math.floor(pos)
          if (this.held && pos - lastStep > 0.6) stepNow(this.held)
        }
        // Steps belong to their nearest beat; a BOOM-to-BOOM window closes once its tick has passed.
        const w = Math.floor((pos + 0.5) / 2)
        if (w > windowSeen) {
          for (let x = windowSeen; x < w; x++) {
            const n = counts.get(x) ?? 0
            if (!n) continue
            if (n === want) {
              got++
              groove.blip(undefined, 1320)
              this.toast(`${label}! ${n} steps in two beats.`)
            } else this.toast(`That was ${NAMES[n] ?? `${n} steps`} (${n} steps). ${label} is ${want}.`)
            this.set({ hint: got < 2 ? `${label}: ${how}. ${2 - got} to go.` : '' })
          }
          windowSeen = w
        }
        return got >= 2
      })
    }
    this.keyHandler = null
    this.held = null
    this.set({ hint: '' })
  }

  /** Week 3, partnered: walk, walk (↓ ↓), triple step (A A A), triple step (↑ ↑ ↑) through each of the three patterns. */
  async footworkPatterns() {
    const lead = this.isLeader ? this.player : this.partner
    const fol = this.isLeader ? this.partner : this.player
    // walk, walk, tri-ple-step, tri-ple-step
    const KEYS: Key[] = ['down', 'down', 'A', 'A', 'A', 'up', 'up', 'up']
    const LABEL: Record<string, string> = { down: '↓', A: 'A', up: '↑' }
    const both = () => {
      this.sink(lead, 2)
      this.sink(fol, 2)
    }
    const pass = (side: Dir): (() => void)[] => [
      () => (this.step(fol, 'down'), this.sink(lead, 2)),
      () => (this.step(lead, side), (lead.dir = 'up')),
      () => this.step(fol, 'down'),
      () => this.step(fol, 'down'),
      () => ((fol.dir = 'up'), this.step(lead, side === 'left' ? 'right' : 'left'), (lead.dir = 'down')),
      both,
      both,
      both,
    ]
    const patterns: [string, (() => void)[]][] = [
      [
        'Sugar Push',
        [
          () => (this.step(lead, 'down'), (lead.dir = 'up')),
          () => this.step(fol, 'down'),
          () => this.step(fol, 'down'),
          both,
          both,
          () => (this.step(fol, 'up'), (fol.dir = 'down')),
          () => (this.step(fol, 'up'), (fol.dir = 'down')),
          () => this.step(lead, 'up'),
        ],
      ],
      ['Left Side Pass', pass('right')],
      ['Half Whip', pass('left')],
    ]
    await this.say('Every pattern is six beats: walk 1, walk 2, triple 3&4, anchor 5&6. Press ↓ ↓, then A A A, then ↑ ↑ ↑.')
    for (const [name, moves] of patterns) {
      for (let i = 0; i < KEYS.length && !this.dead; i++) {
        this.set({ hint: `${name}: ${KEYS.map((k, j) => (j < i ? '✓' : LABEL[k])).join(' ')}` })
        for (;;) {
          const k = await this.nextKey()
          if (k === KEYS[i]) break
          if (k in LABEL) this.toast(`Next is ${LABEL[KEYS[i]]}.`)
        }
        await this.until(() => lead.t >= 1 && fol.t >= 1)
        moves[i]()
        groove.blip(undefined, KEYS[i] === 'A' ? 1500 : 700)
      }
      await this.until(() => lead.t >= 1 && fol.t >= 1)
      this.set({ hint: '' })
      await this.say(`${name}, with footwork!`)
      await this.reset()
    }
  }

  /**
   * Right Side Pass: the leader steps in place on 2 under raised hands, and the follower turns
   * under them, passing on the leader's right.
   */
  async underRight() {
    const lead = this.isLeader ? this.player : this.partner
    const fol = this.isLeader ? this.partner : this.player
    this.armHigh = true
    this.sink(lead, 2)
    lead.steps++
    this.spinning = fol
    this.spinRot = 1
    await this.walk(fol, ['down', 'right', 'down', 'down', 'left'])
    this.spinning = null
    this.spinRot = -1
    fol.dir = 'up'
    lead.dir = 'down'
    this.armHigh = false
    await this.wait(400)
  }
  async lead4() {
    const done = new Set<string>()
    while (done.size < 2 && !this.dead) {
      if (!done.has('RSU')) {
        this.set({ hint: 'Right Side Pass: on a BOOM, press ↓ to step in place and A to raise the hands. Both!' })
        const k = await this.onBoom(['down', 'A'])
        const other: Key = k === 'A' ? 'down' : 'A'
        let both = false
        this.keyHandler = (x) => {
          if (x === other) both = true
        }
        const end = performance.now() + 800
        await this.until(() => both || performance.now() > end)
        this.keyHandler = null
        if (!both) {
          this.toast('Both together: ↓ to step in place and A to raise the hands.')
          continue
        }
        this.set({ hint: '' })
        await this.underRight()
        done.add('RSU')
        await this.say('Right Side Pass!')
        await this.reset()
        continue
      }
      this.set({ hint: 'Passing Tuck: → on a BOOM to step off, then A to raise the hands.' })
      const k = (await this.onBoom(['right'])) as Dir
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
        done.add('LSU')
        await this.say('Passing Tuck!')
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
      // Right Side Pass: they step in place on 2 and raise the hands. Otherwise they step off the slot.
      const rsu = high && side === 'left'
      if (rsu) this.sink(this.partner, 2)
      else {
        await this.walk(this.partner, [side])
        this.partner.dir = 'up'
      }
      await this.wait(350)
      this.armHigh = high
      this.set({ hint: rsu ? 'They stepped in place and raised the hands!' : high ? 'They stepped off and raised the hands!' : 'They stepped off. Hands stayed low.' })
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
      if (rsu) {
        // Under the arch, round your leader's right side.
        this.set({ hint: '' })
        await this.underRight()
        await this.say('Right Side Pass!')
        await this.reset()
        continue
      }
      this.spinning = turn ? this.player : null
      this.step(this.player, 'down')
      await this.travel(this.player, 'down', 2)
      this.spinning = null
      this.player.dir = 'up'
      await this.walk(this.partner, [side === 'left' ? 'right' : 'left'])
      this.partner.dir = 'down'
      await this.say(high ? (side === 'left' ? 'Right Side Pass!' : 'Passing Tuck!') : 'Left Side Pass, beside the hands.')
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

export function DanceGame({ step, bpm, onDone, onMoment, onRole }: StepProps<'social'> & { onMoment?: (i: number) => void; onRole?: (leader: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const beatBadge = useRef<HTMLDivElement>(null)
  const game = useRef<Game | null>(null)
  const [ui, setUi] = useState<Ui>(EMPTY_UI)
  useStopGrooveOnUnmount()
  useWakeLock(!ui.title)
  // Tell the page which of the seven moments is on screen.
  const moment = ui.banner ? String(GAME_ORDER.findIndex((st) => STAGES[st].name === ui.banner) + 1) : undefined
  useEffect(() => {
    if (moment) {
      note('game.stage', { stage: ui.banner })
      onMoment?.(Number(moment) - 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment])

  useEffect(() => {
    const g = new Game(canvas.current!, step.role === 'leader', step.week, setUi)
    if (onRole) g.askRole = onRole
    g.beatEl = beatBadge.current
    game.current = g
    const stopState = provideState('game', () => g.state())
    // Every game input goes through here, so it is tracked with the state the player saw, then applied.
    const input = (kind: string, arg?: unknown, via = 'replay') => {
      if (g.dead) return
      track(`game.${kind}`, arg === undefined ? { via } : { arg, via })
      if (kind === 'press') g.press(arg as Dir)
      else if (kind === 'release') g.release(arg as Dir | undefined)
      else if (kind === 'A') g.pressA()
      else if (kind === 'B') g.pressB()
      else if (kind === 'pick') g.pick(arg as number)
    }
    g.input = input
    setGameInput(input)
    let alive = true
    void g.run(step.week, step.moments, bpm).then(() => {
      if (alive && !g.dead) {
        g.musicBpm = 0
        groove.stop()
        onDone(1)
      }
    })
    // Typing in a form (like feedback) is not a game control.
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select')
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      if (KEYS[e.key]) {
        e.preventDefault()
        // Holding a key is one press: the game keeps you walking while it is held, as on the touch pad.
        if (!e.repeat) input('press', KEYS[e.key], 'key')
      } else if (e.key === 'x' || e.key === 'Backspace') {
        e.preventDefault()
        if (!e.repeat) input('B', undefined, 'key')
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z') {
        e.preventDefault()
        if (!e.repeat) input('A', undefined, 'key')
      }
    }
    const up = (e: KeyboardEvent) => KEYS[e.key] && input('release', KEYS[e.key], 'key')
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      alive = false
      stopState()
      setGameInput(null)
      g.destroy()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const g = () => game.current
  const send = (kind: string, arg?: unknown) => g()?.input(kind, arg, 'touch')
  // A release only counts when that direction is held, so sliding a finger off the pad is not an event.
  const off = (d: Dir) => () => g()?.held === d && send('release', d)
  const pad = (d: Dir) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      send('press', d)
    },
    onPointerUp: off(d),
    onPointerLeave: off(d),
    onPointerCancel: off(d),
  })
  const a = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      send('A')
    },
  }

  return (
    <div className="gba">
      <div className="gba-screen">
        <canvas ref={canvas} width={W} height={H} aria-label="A pixel-art dance hall" />
        {ui.banner && <div className="gb-banner">{ui.banner}</div>}
        <div className="gb-beat" ref={beatBadge} hidden aria-hidden="true">
          <span className="boom">BOOM</span>
          <span className="tick">TICK</span>
        </div>
        {ui.toast && !ui.text && !ui.menu && <div className="gb-toast">{ui.toast}</div>}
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
              <li key={o} role="option" aria-selected={ui.cursor === i} onPointerDown={() => send('pick', i)}>
                <span>{ui.cursor === i ? '▶' : ''}</span>
                {o}
              </li>
            ))}
          </ul>
        )}
        {ui.title && (
          <div className="gb-title" {...a}>
            <b>8 BIT WCS</b>
            <span>
              Part {step.week} · {WEEKS[step.week - 1].title}
            </span>
            <i>PRESS A</i>
          </div>
        )}
        {ui.end && (
          <div className="gb-title" {...a}>
            <b>DANCE COMPLETE!</b>
            <span>★ ★ ★</span>
            <i>PRESS A TO FINISH PART {step.week}</i>
          </div>
        )}
      </div>
      {ui.end && (
        <button className="btn primary big gb-finish" onClick={() => send('A')}>
          Finish part {step.week}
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
            send('B')
          }}>
            B
          </button>
          <button className="a" aria-label="A" {...a}>
            A
          </button>
        </div>
      </div>
    </div>
  )
}
