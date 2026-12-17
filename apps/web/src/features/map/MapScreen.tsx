import { ShareAction } from '../../ui/ShareAction.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { WorldNode } from '../../data/client.ts'
import { Status } from '../../ui/Screen.tsx'
import { MapRenderer, type MapCameraTarget, type MapHandle, type MapWalker } from '../../pixel/MapRenderer.tsx'
import { routePoints, shortestPath } from './layout.ts'
import { NodeCard } from './NodeCard.tsx'
import { SinceStrip } from './SinceStrip.tsx'
import { LocalDance } from './LocalDance.tsx'
import { describeNode, nodeHref } from './nodeHref.ts'
import { mapLink, useMapWorld } from './useMapWorld.ts'
import './map.css'

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'friends', label: 'Friends', test: (n: WorldNode) => n.kind === 'friend' },
  { id: 'coaches', label: 'Coaches', test: (n: WorldNode) => n.kind === 'coach' },
  { id: 'places', label: 'Places', test: (n: WorldNode) => n.kind === 'event' || n.kind === 'metro' },
  { id: 'new', label: 'New', test: (n: WorldNode) => n.isNew },
] as const
type FilterId = (typeof FILTERS)[number]['id']

/** S10. The world map: your home in the middle, friends, coaches and events around it, roads between. */
export function MapScreen() {
  const { world, layout, isPending, error, keep } = useMapWorld()
  const [params] = useSearchParams()
  const focus = params.get('focus')
  const navigate = useNavigate()
  const map = useRef<MapHandle>(null)
  const [filter, setFilter] = useState<FilterId>('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [camera, setCamera] = useState<MapCameraTarget | null>(null)
  const [walking, setWalking] = useState(false)
  const [focused, setFocused] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // From search (?focus=id): select the node and fly there, once per focus.
  const target = focus ? layout?.pos.get(focus) : undefined
  if (focus && target && focused !== focus) {
    setFocused(focus)
    setSelected(focus)
    setCamera({ x: target.x, y: target.y, key: focus })
  }

  const byId = useMemo(() => new Map((world?.nodes ?? []).map((n) => [n.id, n])), [world])
  const dimmed = useMemo(() => {
    const test = FILTERS.find((f) => f.id === filter)!.test
    return new Set((world?.nodes ?? []).filter((n) => n.kind !== 'me' && !test(n)).map((n) => n.id))
  }, [world, filter])
  const walkers = useMemo<MapWalker[]>(
    () => (world?.nodes ?? []).filter((n) => n.kind === 'friend' || n.kind === 'coach').slice(0, 30).map((n) => ({ id: n.id, look: n.sprite })),
    [world],
  )
  const node = selected ? byId.get(selected) : undefined

  const walkThere = async () => {
    if (!layout || !node) return
    // Your own home: you're already there, so straight inside.
    if (node.kind === 'me') return void navigate(nodeHref(node))
    const me = layout.meId
    const route = (me && shortestPath(layout.roads, layout.pos, me, node.id)) || [node.id]
    setWalking(true)
    await map.current?.walkAlong(routePoints(route, layout.pos))
    if (!alive.current) return
    setWalking(false)
    if (node.kind !== 'metro') navigate(nodeHref(node))
  }

  return (
    <main className="map-screen" data-testid="screen-map">
      {layout && (
        <MapRenderer
          ref={map}
          nodes={layout.nodes}
          edges={layout.roads}
          regions={layout.regions}
          island={layout.island}
          bounds={layout.bounds}
          meId={layout.meId}
          walkers={walkers}
          selected={selected}
          onSelect={setSelected}
          camera={camera}
          dimmed={dimmed}
          describe={describeNode}
          rememberAs="world"
        />
      )}
      <div className="map-top">
        <div className="screen-head map-head">
          <h1 className="grow">Map</h1>
          <ShareAction to="/share/card" label="Share my dance card" testid="map-share" />
        </div>
        <Link to={mapLink('/map/search', keep)} className="map-search-link">
          <SearchIcon />
          Search
        </Link>
        <div className="map-chips" role="group" aria-label="Show on the map">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <Status loading={isPending} error={error} />
      </div>
      <div className="map-zoom">
        <button type="button" className="map-tool" aria-label="Zoom in" onClick={() => map.current?.zoomBy(1)}>+</button>
        <button type="button" className="map-tool" aria-label="Zoom out" onClick={() => map.current?.zoomBy(-1)}>−</button>
        <button type="button" className="map-tool map-me" aria-label="Back to me" onClick={() => map.current?.recenter()}>Me</button>
      </div>
      <div className="map-bottom">
        {node ? <NodeCard key={node.id} node={node} walking={walking} onWalk={walkThere} onClose={() => setSelected(null)} /> : (<>{world && !world.nodes.some((n) => n.kind === 'event') && <LocalDance />}<SinceStrip /></>)}
      </div>
    </main>
  )
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M2 0h4v1H2zM1 1h1v1H1zM6 1h1v1H6zM0 2h1v4H0zM7 2h1v4H7zM1 6h1v1H1zM6 6h1v1H6zM2 7h4v1H2zM7 7h1v1H7zM8 8h1v1H8zM9 9h1v1H9z" fill="currentColor" />
    </svg>
  )
}
