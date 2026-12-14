// WS-MAP: the layout is deterministic, collision-free, and adding a friend
// never moves anyone already on the map (property tests over random worlds).
import { describe, expect, it } from 'vitest'
import type { World, WorldNode } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import {
  buildRoads, layoutWorld, placeNodes, rng, routePoints, shortestPath, slotFor,
} from '../src/features/map/layout.ts'
import { syntheticWorld } from '../src/features/map/synthetic.ts'
import { fuzzyFilter, fuzzyScore } from '../src/features/map/fuzzy.ts'
import { eventTime } from '../src/features/map/eventTime.ts'

const node = (id: string, kind: WorldNode['kind'] = 'friend'): WorldNode => ({
  id, kind, name: id, ref: kind === 'metro' ? null : { kind: kind === 'event' ? 'event' : 'user', id }, scene: 'dc', isNew: false,
})

/** A random world: you, n others with random ids, maybe the Metro, random friendships. */
function randomWorld(seed: number): World {
  const r = rng(seed)
  const n = 1 + Math.floor(r() * 80)
  const ids = new Set<string>()
  while (ids.size < n) ids.add(`u_${Math.floor(r() * 1e9).toString(36)}`)
  const nodes: WorldNode[] = [node('u_me', 'me'), ...[...ids].map((id) => node(id, r() < 0.1 ? 'event' : r() < 0.1 ? 'coach' : 'friend'))]
  if (r() < 0.7) nodes.splice(1 + Math.floor(r() * n), 0, node('metro', 'metro'))
  const edges = []
  for (let i = 0; i < n; i++) {
    const a = nodes[Math.floor(r() * nodes.length)].id
    const b = nodes[Math.floor(r() * nodes.length)].id
    if (a !== b) edges.push({ from: a, to: b })
  }
  return { nodes, edges }
}

const positions = (w: World) => Object.fromEntries([...layoutWorld(w).pos].map(([id, p]) => [id, [p.x, p.y]]))

describe('map layout', () => {
  it('puts home at the centre and the Metro in its fixed cell', () => {
    const pos = placeNodes(['u_me', 'a', 'metro', 'b'], 'u_me')
    expect(pos.get('u_me')).toMatchObject({ x: 0, y: 0, gx: 0, gy: 0 })
    expect(pos.get('metro')).toMatchObject({ gx: 2, gy: 1 })
  })

  it('fills the innermost ring first', () => {
    const ids = Array.from({ length: 8 }, (_, i) => `f${i}`)
    const pos = placeNodes(['u_me', ...ids], 'u_me')
    for (const id of ids) expect(Math.max(Math.abs(pos.get(id)!.gx), Math.abs(pos.get(id)!.gy))).toBe(1)
    const ninth = placeNodes(['u_me', ...ids, 'f8'], 'u_me').get('f8')!
    expect(Math.max(Math.abs(ninth.gx), Math.abs(ninth.gy))).toBe(2)
  })

  it('a slot depends only on the id and the taken cells', () => {
    const taken = new Set(['0,0', '1,0', '-1,-1'])
    expect(slotFor('maya', taken)).toEqual(slotFor('maya', new Set(taken)))
    expect(taken.has(slotFor('maya', taken).join(','))).toBe(false)
  })

  it('property: the same world gives the same positions (300 random worlds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const w = randomWorld(seed)
      expect(positions(w)).toEqual(positions(structuredClone(w)))
    }
  })

  it('property: no two nodes share a cell, and roads connect every node (300 random worlds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const w = randomWorld(seed)
      const { pos, roads, meId } = layoutWorld(w)
      const cells = [...pos.values()].map((p) => `${p.gx},${p.gy}`)
      expect(new Set(cells).size).toBe(cells.length)
      for (const id of pos.keys()) expect(shortestPath(roads, pos, meId!, id), `${seed}: ${id}`).not.toBeNull()
    }
  })

  it('property: adding one friend moves no existing node (500 random worlds)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const w = randomWorld(seed)
      const before = positions(w)
      const r = rng(seed * 7919)
      const added: World = {
        nodes: [...w.nodes, node(`new_${Math.floor(r() * 1e9).toString(36)}`)],
        edges: [...w.edges, { from: 'u_me', to: w.nodes[Math.floor(r() * w.nodes.length)].id }],
      }
      const after = positions(added)
      for (const [id, p] of Object.entries(before)) expect(after[id], `seed ${seed}, ${id}`).toEqual(p)
    }
  })

  it('adding a friend through the fake client appends them, so nobody moves', async () => {
    const c = createFakeClient()
    const before = positions(await c.world())
    await c.addFriend({ handle: 'sam', via: 'qr' })
    const world = await c.world()
    expect(world.nodes.at(-2)?.id).toBe('u_sam')
    const after = positions(world)
    for (const [id, p] of Object.entries(before)) expect(after[id]).toEqual(p)
  })

  it('marks coaches from coach: true, not a fixed list', async () => {
    const c = createFakeClient()
    const world = await c.world()
    expect(world.nodes.filter((n) => n.kind === 'coach').map((n) => n.id).sort()).toEqual(['u_rio', 'u_wren'])
    c.db.users.u_maya.coach = true
    expect((await c.world()).nodes.find((n) => n.id === 'u_maya')?.kind).toBe('coach')
  })

  it('roads form a spanning tree plus a few extra friend links, preferring friendships', () => {
    const w = syntheticWorld(120)
    const { pos, roads } = layoutWorld(w)
    expect(roads.length).toBeGreaterThanOrEqual(pos.size - 1)
    expect(roads.length).toBeLessThanOrEqual(pos.size - 1 + Math.max(2, Math.floor(pos.size / 8)))
    const placed = [...pos.values()]
    expect(buildRoads(placed, w.edges)).toEqual(roads)
  })

  it('a walk follows the roads in axis-aligned steps', () => {
    const { pos, roads, meId } = layoutWorld(syntheticWorld(60))
    const route = shortestPath(roads, pos, meId!, 'syn_40')!
    expect(route[0]).toBe(meId)
    expect(route.at(-1)).toBe('syn_40')
    const pts = routePoints(route, pos)
    for (let i = 1; i < pts.length; i++) expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true)
  })

  it('puts locked regions (other scenes, More regions) outside the island', () => {
    const w: World = { nodes: [node('u_me', 'me'), { ...node('omar'), scene: 'nyc' }, node('metro', 'metro')], edges: [] }
    const { regions, island } = layoutWorld(w)
    expect(regions.map((r) => r.label)).toEqual(['NYC region', 'More regions'])
    for (const r of regions) expect(r.x).toBeGreaterThan(island.x + island.w)
  })
})

describe('map search', () => {
  const names = ['Bop Night', 'Bonnie', 'Coach Wren', 'Maya', 'Sunday Social', 'Body rolls']
  it('matches letters in order, best first', () => {
    expect(fuzzyFilter('bo', names, (s) => s)).toEqual(['Bonnie', 'Bop Night', 'Body rolls']) // prefix ties: shorter first
    expect(fuzzyFilter('cw', names, (s) => s)).toEqual(['Coach Wren'])
    expect(fuzzyScore('zz', 'Maya')).toBeNull()
    expect(fuzzyFilter('ss', names, (s) => s)[0]).toBe('Sunday Social')
  })
  it('ignores case and accents', () => {
    expect(fuzzyScore('JOSE', 'José')).not.toBeNull()
  })
  it('any synthetic node is found from its full name', () => {
    const w = syntheticWorld(300)
    for (const n of w.nodes) expect(fuzzyFilter(n.name, w.nodes, (x) => x.name)[0].name).toBe(n.name)
  })
})

describe('event time', () => {
  it('reads a weekly rule', () => {
    expect(eventTime({ schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:30' })).toBe('Thursdays · 8 pm–11:30 pm')
    expect(eventTime({ schedule: 'FREQ=DAILY', startTime: '12:00', endTime: '00:15' })).toBe('Every day · 12 pm–12:15 am')
  })
})

describe('coach flag in the fake client', () => {
  it('saveMe keeps an admin-set coach flag', async () => {
    const c = createFakeClient()
    c.db.users.u_me.coach = true
    const saved = await c.saveMe({ catchphrase: 'Frame first', studio: { room: 'loft' } })
    expect(saved.coach).toBe(true)
    expect((await c.world()).nodes.find((n) => n.id === 'u_me')?.kind).toBe('me')
  })
  it('saveMe never adds a coach flag', async () => {
    const c = createFakeClient()
    expect((await c.saveMe({ catchphrase: 'Hi' })).coach).toBeUndefined()
  })
})
