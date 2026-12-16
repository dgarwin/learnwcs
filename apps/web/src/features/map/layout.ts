// The world map's layout (S10), as pure functions: where every node sits, the
// roads between them, the island they stand on and the fogged regions beyond.
//
// Placement is a seeded grid around your home. Home is cell (0, 0) and the
// Metro has a fixed cell. Every other node takes, in the order given, the free
// cell of the innermost ring with room whose hash with the node's id is the
// smallest. So a node's cell depends only on its id and on which cells the
// nodes before it took. world() lists nodes in the order they joined your
// world, so a new friend comes last and can never move anyone already there.
import { MAP_CELL, type MapEdge, type MapNode, type MapRegion, type MapRect } from '../../pixel/MapRendererScene.ts'
import type { World, WorldNode } from '../../data/client.ts'

/** One grid cell, in world pixels. A node sits near the centre of its cell. */
export const CELL_W = MAP_CELL.w
export const CELL_H = MAP_CELL.h
/** The Metro's cell, always kept for it (so having one or not moves nobody). */
export const METRO_CELL: readonly [number, number] = [2, 1]
const HOME_CELL: readonly [number, number] = [0, 0]

/** FNV-1a, 32 bits. Stable across runs and platforms. */
export function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** A small seeded PRNG (mulberry32): the same seed gives the same sequence. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cellKey = (gx: number, gy: number) => `${gx},${gy}`

/** Every cell at Chebyshev distance r from home, in a fixed order. */
export function ringCells(r: number): [number, number][] {
  if (r === 0) return [[0, 0]]
  const out: [number, number][] = []
  for (let gx = -r; gx <= r; gx++) {
    for (let gy = -r; gy <= r; gy++) if (Math.max(Math.abs(gx), Math.abs(gy)) === r) out.push([gx, gy])
  }
  return out
}

/**
 * The cell for `id` given the cells already taken: the innermost ring with a
 * free cell, and in it the free cell whose hash with the id is smallest.
 */
export function slotFor(id: string, taken: ReadonlySet<string>): [number, number] {
  for (let r = 1; ; r++) {
    let best: [number, number] | null = null
    let bestHash = Infinity
    for (const [gx, gy] of ringCells(r)) {
      if (taken.has(cellKey(gx, gy))) continue
      const h = hash32(`${id}@${gx},${gy}`)
      if (h < bestHash) {
        bestHash = h
        best = [gx, gy]
      }
    }
    if (best) return best
  }
}

/** A node's nudge inside its cell, so the map does not look like graph paper. Home and Metro stay put. */
function jitter(id: string): [number, number] {
  const h = hash32(`${id}~jitter`)
  return [(h % 25) - 12, ((h >>> 8) % 17) - 8]
}

export interface Placed {
  id: string
  gx: number
  gy: number
  /** World pixels (integers). */
  x: number
  y: number
}

/**
 * Places nodes in the order given. `meId` gets home, `metro` its fixed cell,
 * everyone else `slotFor` their id. Pure: the same input gives the same output.
 */
export function placeNodes(ids: readonly string[], meId: string | null): Map<string, Placed> {
  const out = new Map<string, Placed>()
  const taken = new Set<string>([cellKey(...HOME_CELL), cellKey(...METRO_CELL)])
  const put = (id: string, gx: number, gy: number, nudge: boolean) => {
    const [jx, jy] = nudge ? jitter(id) : [0, 0]
    out.set(id, { id, gx, gy, x: gx * CELL_W + jx, y: gy * CELL_H + jy })
  }
  for (const id of ids) {
    if (out.has(id)) continue
    if (id === meId) put(id, ...HOME_CELL, false)
    else if (id === 'metro') put(id, ...METRO_CELL, false)
    else {
      const [gx, gy] = slotFor(id, taken)
      taken.add(cellKey(gx, gy))
      put(id, gx, gy, true)
    }
  }
  return out
}

/** Road length between two nodes: roads are L-shaped (across, then down), so Manhattan distance. */
const manhattan = (a: Placed, b: Placed) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/**
 * Roads: a minimum spanning tree over the nodes (Prim's, Manhattan length),
 * where a friendship halves a link's cost so roads prefer to run between
 * friends, plus a few extra short links between friends.
 */
export function buildRoads(placed: readonly Placed[], friendships: readonly { from: string; to: string }[]): MapEdge[] {
  const n = placed.length
  if (n < 2) return []
  const friends = new Set(friendships.map((e) => pairKey(e.from, e.to)))
  const cost = (i: number, j: number) => {
    const d = manhattan(placed[i], placed[j])
    return friends.has(pairKey(placed[i].id, placed[j].id)) ? d * 0.5 : d
  }
  // Prim's from node 0, ties broken by id so the tree is deterministic.
  const inTree = new Array<boolean>(n).fill(false)
  const best = new Array<number>(n).fill(Infinity)
  const parent = new Array<number>(n).fill(-1)
  best[0] = 0
  const roads: MapEdge[] = []
  const have = new Set<string>()
  for (let k = 0; k < n; k++) {
    let u = -1
    for (let i = 0; i < n; i++) {
      if (inTree[i]) continue
      if (u === -1 || best[i] < best[u] || (best[i] === best[u] && placed[i].id < placed[u].id)) u = i
    }
    inTree[u] = true
    if (parent[u] >= 0) {
      roads.push(edge(placed[parent[u]].id, placed[u].id))
      have.add(pairKey(placed[parent[u]].id, placed[u].id))
    }
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue
      const c = cost(u, v)
      if (c < best[v] || (c === best[v] && parent[v] >= 0 && placed[u].id < placed[parent[v]].id)) {
        best[v] = c
        parent[v] = u
      }
    }
  }
  // A few extra short links between friends make loops, so walks are not all via one trunk.
  const index = new Map(placed.map((p) => [p.id, p]))
  const extras = friendships
    .map((e) => [index.get(e.from), index.get(e.to)] as const)
    .filter((pair): pair is readonly [Placed, Placed] => !!pair[0] && !!pair[1] && pair[0].id !== pair[1].id)
    .filter(([a, b]) => !have.has(pairKey(a.id, b.id)) && manhattan(a, b) <= 2.2 * CELL_W)
    .sort((p, q) => manhattan(...p) - manhattan(...q) || pairKey(p[0].id, p[1].id).localeCompare(pairKey(q[0].id, q[1].id)))
  const limit = Math.max(2, Math.floor(n / 8))
  for (const [a, b] of extras) {
    if (roads.length - (n - 1) >= limit) break
    const k = pairKey(a.id, b.id)
    if (have.has(k)) continue
    have.add(k)
    roads.push(edge(a.id, b.id))
  }
  return roads
}

const edge = (a: string, b: string): MapEdge => (a < b ? { from: a, to: b } : { from: b, to: a })

/** Shortest road route (Dijkstra, Manhattan lengths) as a list of node ids, or null if unreachable. */
export function shortestPath(
  roads: readonly MapEdge[], pos: ReadonlyMap<string, { x: number; y: number }>, from: string, to: string,
): string[] | null {
  if (from === to) return [from]
  const adj = new Map<string, string[]>()
  for (const r of roads) {
    if (!adj.has(r.from)) adj.set(r.from, [])
    if (!adj.has(r.to)) adj.set(r.to, [])
    adj.get(r.from)!.push(r.to)
    adj.get(r.to)!.push(r.from)
  }
  const dist = new Map<string, number>([[from, 0]])
  const prev = new Map<string, string>()
  const done = new Set<string>()
  for (;;) {
    let u: string | null = null
    for (const [id, d] of dist) if (!done.has(id) && (u === null || d < dist.get(u)! || (d === dist.get(u)! && id < u))) u = id
    if (u === null) return null
    if (u === to) break
    done.add(u)
    const pu = pos.get(u)!
    for (const v of adj.get(u) ?? []) {
      const pv = pos.get(v)
      if (!pv || done.has(v)) continue
      const d = dist.get(u)! + Math.abs(pu.x - pv.x) + Math.abs(pu.y - pv.y)
      if (d < (dist.get(v) ?? Infinity)) {
        dist.set(v, d)
        prev.set(v, u)
      }
    }
  }
  const path = [to]
  while (path[0] !== from) path.unshift(prev.get(path[0])!)
  return path
}

/** The points a walker passes along a route: each road goes across first, then down. */
export function routePoints(route: readonly string[], pos: ReadonlyMap<string, { x: number; y: number }>): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < route.length; i++) {
    const p = pos.get(route[i])!
    if (i === 0) {
      pts.push({ x: p.x, y: p.y })
      continue
    }
    const a = pos.get(route[i - 1])!
    // A road runs from its lower id across, then down (as drawn); walk the same corner either way.
    const corner = route[i - 1] < route[i] ? { x: p.x, y: a.y } : { x: a.x, y: p.y }
    if (corner.x !== a.x || corner.y !== a.y) pts.push(corner)
    pts.push({ x: p.x, y: p.y })
  }
  return pts
}

export interface WorldLayout {
  nodes: MapNode[]
  roads: MapEdge[]
  regions: MapRegion[]
  /** The island (grass). */
  island: MapRect
  /** Everything drawn, including the sea around the island and the regions. */
  bounds: MapRect
  pos: Map<string, Placed>
  meId: string | null
}

const SCENE_NAMES: Record<string, string> = { dc: 'DC', nyc: 'NYC', la: 'LA', sf: 'SF', atl: 'Atlanta', chi: 'Chicago' }
export const sceneName = (s: string) => SCENE_NAMES[s] ?? s.toUpperCase()

/** Lays out a whole world: positions, roads, the island, and locked regions under fog. */
export function layoutWorld(world: World): WorldLayout {
  const me = world.nodes.find((n) => n.kind === 'me') ?? null
  const meId = me?.id ?? null
  const pos = placeNodes(world.nodes.map((n) => n.id), meId)
  const byId = new Map<string, WorldNode>(world.nodes.map((n) => [n.id, n]))
  const placed = [...pos.values()]
  const nodes: MapNode[] = placed.map((p) => {
    const n = byId.get(p.id)!
    return { id: p.id, kind: n.kind, name: n.name, x: p.x, y: p.y, look: n.sprite, isNew: n.isNew }
  })
  const roads = buildRoads(placed, world.edges)

  let [minX, minY, maxX, maxY] = [0, 0, 0, 0]
  for (const p of placed) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const island: MapRect = {
    x: minX - CELL_W, y: minY - CELL_H, w: maxX - minX + 2 * CELL_W, h: maxY - minY + 2 * CELL_H,
  }
  // Locked regions: one per other scene among the nodes, then "More regions
  // coming soon", out at sea east of the island.
  const home = me?.scene ?? 'dc'
  const scenes = [...new Set(world.nodes.map((n) => n.scene).filter((s) => s !== home))].sort()
  const RW = 176
  const RH = 120
  const rx = island.x + island.w + 56
  const regions: MapRegion[] = [
    ...scenes.map((s) => ({ id: `region:${s}`, label: `${sceneName(s)} region`, x: rx, y: 0, w: RW, h: RH })),
    { id: 'region:more', label: 'More regions coming soon', x: rx, y: 0, w: RW, h: RH },
  ]
  const metroY = pos.get('metro')?.y ?? (meId ? pos.get(meId)?.y : undefined) ?? 0
  const top = Math.min(island.y + 24, metroY - Math.round((regions.length * (RH + 32)) / 2))
  regions.forEach((r, i) => {
    r.y = top + i * (RH + 32)
  })
  const regionBottom = regions.length ? regions[regions.length - 1].y + RH : island.y + island.h
  const pad = 96
  const bounds: MapRect = {
    x: island.x - pad,
    y: Math.min(island.y, top) - pad,
    w: rx + RW + pad - (island.x - pad),
    h: Math.max(island.y + island.h, regionBottom) + pad - (Math.min(island.y, top) - pad),
  }
  return { nodes, roads, regions, island, bounds, pos, meId }
}
