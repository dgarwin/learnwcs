// A synthetic world of N nodes for performance tests and demos: /map?synthetic=300.
// Only the fake data client honours it (see useMapWorld).
import type { SpriteLook } from '@8bit/shared'
import type { World, WorldNode } from '../../data/client.ts'
import { rng } from './layout.ts'

const SKIN = ['#e0a878', '#9a6440', '#f1c9a5', '#6e4428', '#c98b62', '#8d5524']
const HAIR = ['#1d130e', '#8a5a2b', '#d8b25a', '#b5452b', '#4a2a17', '#111111']
const TOP = ['#ff7a66', '#8a7bff', '#ffc94a', '#5fbf6a', '#3fd6c4', '#f5f0e6']
const BOTTOM = ['#26324f', '#1d1d22', '#3b3b45']
const FIRST = ['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu', 'Mo', 'Nia', 'Oz', 'Pip', 'Quin', 'Ray', 'Sol', 'Tess', 'Uma', 'Vic', 'Wes', 'Xan', 'Yui', 'Zed']

/** A seeded world: you, N-2 friends, coaches and events, and the Metro. */
export function syntheticWorld(count: number, seed = 8): World {
  const r = rng(seed)
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  const look = (): SpriteLook => ({ skin: pick(SKIN), hair: pick(HAIR), hairLong: r() < 0.5, top: pick(TOP), bottom: pick(BOTTOM), shoes: '#f5f0e6' })
  const n = Math.max(2, Math.min(2000, Math.floor(count)))
  const nodes: WorldNode[] = [{ id: 'u_me', kind: 'me', name: 'You', sprite: look(), ref: { kind: 'user', id: 'u_me' }, scene: 'dc', isNew: false }]
  for (let i = 1; i < n - 1; i++) {
    const roll = r()
    const id = `syn_${i}`
    if (roll < 0.06) nodes.push({ id, kind: 'event', name: `Social night ${i}`, ref: { kind: 'event', id }, scene: 'dc', isNew: r() < 0.1 })
    else nodes.push({
      id, kind: roll < 0.12 ? 'coach' : 'friend', name: `${roll < 0.12 ? 'Coach ' : ''}${pick(FIRST)} ${i}`, sprite: look(),
      ref: { kind: 'user', id }, scene: 'dc', isNew: r() < 0.1,
    })
  }
  nodes.push({ id: 'metro', kind: 'metro', name: 'Metro', ref: null, scene: 'dc', isNew: false })
  const edges = []
  for (let i = 1; i < n - 1; i++) {
    edges.push({ from: 'u_me', to: `syn_${i}` })
    if (r() < 0.5) edges.push({ from: `syn_${i}`, to: `syn_${1 + Math.floor(r() * (n - 2))}` })
  }
  return { nodes, edges: edges.filter((e) => e.from !== e.to) }
}
