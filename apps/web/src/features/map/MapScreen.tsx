import { ShareAction } from '../../ui/ShareAction.tsx'
import { AppMenu } from '../../ui/AppMenu.tsx'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Status } from '../../ui/Screen.tsx'
import { MapRenderer, type MapCameraTarget, type MapHandle, type MapWalker } from '../../pixel/MapRenderer.tsx'
import { NodeCard } from './NodeCard.tsx'
import { SinceStrip } from './SinceStrip.tsx'
import { LocalDance } from './LocalDance.tsx'
import { describeNode, nodeHref } from './nodeHref.ts'
import { mapLink, useMapWorld } from './useMapWorld.ts'
import './map.css'

/** No roads between houses: everyone just dances by their own. */
const NO_ROADS: [] = []

/** S10, Friends: the world map, your home in the middle, friends, coaches and events around it. */
export function MapScreen() {
  const { world, layout, isPending, error, keep } = useMapWorld()
  const [params] = useSearchParams()
  const focus = params.get('focus')
  const navigate = useNavigate()
  const map = useRef<MapHandle>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [camera, setCamera] = useState<MapCameraTarget | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  // From search (?focus=id): select the node and fly there, once per focus.
  const target = focus ? layout?.pos.get(focus) : undefined
  if (focus && target && focused !== focus) {
    setFocused(focus)
    setSelected(focus)
    setCamera({ x: target.x, y: target.y, key: focus })
  }

  const byId = useMemo(() => new Map((world?.nodes ?? []).map((n) => [n.id, n])), [world])
  const walkers = useMemo<MapWalker[]>(
    // Everyone dances by their own house: you first, then friends and coaches.
    () => (world?.nodes ?? [])
      .filter((n) => n.kind === 'me' || n.kind === 'friend' || n.kind === 'coach')
      .sort((a, b) => (a.kind === 'me' ? -1 : b.kind === 'me' ? 1 : 0))
      .slice(0, 30)
      .map((n) => ({ id: n.id, look: n.sprite, ...(n.move ? { move: n.move } : {}) })),
    [world],
  )
  const node = selected ? byId.get(selected) : undefined

  // No walking: you teleport straight in. The metro has nowhere to go yet, so the map just looks there.
  const teleport = () => {
    if (!layout || !node) return
    if (node.kind === 'metro') {
      const at = layout.pos.get(node.id)
      if (at) setCamera({ x: at.x, y: at.y, key: `metro-${Date.now()}` })
      return
    }
    navigate(nodeHref(node))
  }

  return (
    <main className="map-screen" data-testid="screen-map">
      {layout && (
        <MapRenderer
          ref={map}
          nodes={layout.nodes}
          edges={NO_ROADS}
          regions={layout.regions}
          island={layout.island}
          bounds={layout.bounds}
          meId={layout.meId}
          walkers={walkers}
          selected={selected}
          onSelect={setSelected}
          camera={camera}
          describe={describeNode}
          rememberAs="world"
        />
      )}
      <div className="map-top">
        <div className="screen-head map-head">
          <AppMenu />
          <h1 className="grow">Friends</h1>
          <ShareAction to="/share/card" label="Share my dance card" testid="map-share" />
        </div>
        <Link to={mapLink('/friends/search', keep)} className="map-search-link">
          <SearchIcon />
          Search people and places
        </Link>
        <Status loading={isPending} error={error} />
      </div>
      <div className="map-zoom">
        <button type="button" className="map-tool" aria-label="Zoom in" onClick={() => map.current?.zoomBy(1)}>+</button>
        <button type="button" className="map-tool" aria-label="Zoom out" onClick={() => map.current?.zoomBy(-1)}>−</button>
        <button type="button" className="map-tool map-me" aria-label="Back to me" onClick={() => map.current?.recenter()}>Me</button>
      </div>
      <div className="map-bottom">
        {node ? <NodeCard key={node.id} node={node} onGo={teleport} onClose={() => setSelected(null)} /> : (<>{world && !world.nodes.some((n) => n.kind === 'event') && <LocalDance />}<SinceStrip /></>)}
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
