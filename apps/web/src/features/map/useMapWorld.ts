// The world the map shows: world() from the DataClient, or (fake client only)
// a synthetic world of N nodes from ?synthetic=N, for performance tests.
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { World } from '../../data/client.ts'
import { useWorld } from '../../data/hooks.ts'
import { dataKind } from '../../data/select.ts'
import { layoutWorld, type WorldLayout } from './layout.ts'
import { syntheticWorld } from './synthetic.ts'
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH

export interface MapWorld {
  world?: World
  layout?: WorldLayout
  isPending: boolean
  error: unknown
  /** The query to keep on links between /map and /map/search (e.g. "?synthetic=300"). */
  keep: string
}

export function useMapWorld(): MapWorld {
  const [params] = useSearchParams()
  const real = useWorld()
  const n = dataKind() === 'fake' ? Number(params.get('synthetic') ?? 0) : 0
  const synthetic = useMemo(() => (n > 0 ? syntheticWorld(n) : undefined), [n])
  // WS-LAUNCH: blocked people (and their roads) are not on the map.
  const blocked = useBlocked()
  const realWorld = useMemo(() => {
    const w = real.data
    if (!w || blocked.ids.size === 0) return w
    const nodes = w.nodes.filter((n) => !(n.ref?.kind === 'user' && blocked.ids.has(n.ref.id)))
    const keepIds = new Set(nodes.map((n) => n.id))
    return { nodes, edges: w.edges.filter((e) => keepIds.has(e.from) && keepIds.has(e.to)) }
  }, [real.data, blocked.ids])
  const world = synthetic ?? realWorld
  const layout = useMemo(() => (world ? layoutWorld(world) : undefined), [world])
  return {
    world, layout,
    isPending: synthetic ? false : real.isPending,
    error: synthetic ? null : real.error,
    keep: n > 0 ? `synthetic=${n}` : '',
  }
}

/** A /map or /map/search link that keeps the synthetic-world flag. */
export function mapLink(path: string, keep: string, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams(keep)
  for (const [k, v] of Object.entries(extra)) q.set(k, v)
  const s = q.toString()
  return s ? `${path}?${s}` : path
}
