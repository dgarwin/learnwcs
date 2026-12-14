// <MapRenderer>: the world map on a canvas (canvas component "MapView").
// DPR-aware, drawn at whole-number device scales with smoothing off, so pixel
// art stays crisp at every zoom. Drag to pan, pinch or wheel for whole zoom
// steps. A visually hidden list of the pins as buttons mirrors the canvas for
// screen readers and keyboards.
//
// The camera is readable from the page: the top canvas carries
// data-camera-x / data-camera-y / data-zoom, and window.__map8bit has the
// frame counter and wanderer positions (used by the e2e performance test).
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { MapEngine, type MapDebug, type Point } from './MapRendererEngine.ts'
import type { MapEdge, MapNode, MapRect, MapRegion, MapWalker } from './MapRendererScene.ts'

export type { MapEdge, MapNode, MapRect, MapRegion, MapWalker } from './MapRendererScene.ts'

export interface MapHandle {
  /** Walks your sprite along these world points; resolves on arrival. */
  walkAlong(pts: Point[]): Promise<void>
  recenter(): void
  zoomBy(step: number): void
  flyTo(p: Point, instant?: boolean): void
  readonly camera: Point
}

export interface MapCameraTarget extends Point {
  /** Change it to fly again to the same point. */
  key?: string | number
  instant?: boolean
}

export interface MapRendererProps {
  nodes: MapNode[]
  edges: MapEdge[]
  regions?: MapRegion[]
  island: MapRect
  bounds: MapRect
  walkers?: MapWalker[]
  selected?: string | null
  onSelect?: (id: string | null) => void
  /** Where the camera should go; it flies there whenever this changes. */
  camera?: MapCameraTarget | null
  meId?: string | null
  /** Pins drawn faded and left out of the list (filtered out). */
  dimmed?: ReadonlySet<string>
  /** False for a backdrop: no input, no wanderers, no list. */
  interactive?: boolean
  /** Spoken name for each pin in the hidden list. */
  describe?: (n: MapNode) => string
  /** Remember the camera under this name, and start there next time (unless `camera` is given). */
  rememberAs?: string
  ref?: Ref<MapHandle>
}

declare global {
  interface Window {
    __map8bit?: MapDebug
  }
}

/** Cameras kept between visits, by `rememberAs`. */
const remembered = new Map<string, Point>()

const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function MapRenderer({
  nodes, edges, regions = [], island, bounds, walkers = [], selected = null, onSelect, camera, meId = null,
  dimmed, interactive = true, describe, rememberAs, ref,
}: MapRendererProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLCanvasElement>(null)
  const fg = useRef<HTMLCanvasElement>(null)
  const engine = useRef<MapEngine | null>(null)
  const onSelectRef = useRef(onSelect)
  const restore = useRef<Point | null>(rememberAs && !camera ? remembered.get(rememberAs) ?? null : null)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    const e = new MapEngine(bg.current!, fg.current!, {
      interactive, reducedMotion: reducedMotion(), onSelect: (id) => onSelectRef.current?.(id),
    })
    engine.current = e
    if (interactive) window.__map8bit = e.debug
    const el = wrap.current!
    const fit = () => {
      const r = el.getBoundingClientRect()
      e.resize(Math.round(r.width), Math.round(r.height), window.devicePixelRatio || 1)
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(el)
    window.addEventListener('resize', fit)
    return () => {
      if (rememberAs) remembered.set(rememberAs, e.camera)
      ro?.disconnect()
      window.removeEventListener('resize', fit)
      e.dispose()
      engine.current = null
      if (window.__map8bit === e.debug) delete window.__map8bit
    }
  }, [interactive, rememberAs])

  useEffect(() => {
    engine.current?.setScene({ nodes, roads: edges, regions, island, bounds, dimmed }, meId)
    if (restore.current) {
      engine.current?.flyTo(restore.current, true)
      restore.current = null
    }
  }, [nodes, edges, regions, island, bounds, dimmed, meId, interactive])

  useEffect(() => {
    engine.current?.setWalkers(interactive ? walkers : [])
  }, [walkers, interactive])

  useEffect(() => {
    engine.current?.setSelected(selected)
  }, [selected, interactive])

  const camKey = camera ? `${camera.x},${camera.y},${camera.key ?? ''}` : ''
  useEffect(() => {
    // camKey stands for the target's value, so a new object for the same point does not fly again.
    if (camera) engine.current?.flyTo(camera, camera.instant)
  }, [camKey, interactive]) // oxlint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    walkAlong: (pts) => engine.current?.walkAlong(pts) ?? Promise.resolve(),
    recenter: () => engine.current?.recenter(),
    zoomBy: (step) => engine.current?.zoomBy(step),
    flyTo: (p, instant) => engine.current?.flyTo(p, instant),
    get camera() {
      return engine.current?.camera ?? { x: 0, y: 0 }
    },
  }), [])

  const listed = interactive ? nodes.filter((n) => !dimmed?.has(n.id)) : []
  return (
    <div ref={wrap} className="map-renderer pixelated" data-testid="map-renderer">
      <canvas ref={bg} className="map-canvas" aria-hidden="true" />
      <canvas
        ref={fg}
        className="map-canvas"
        data-testid="map-canvas"
        aria-hidden="true"
        style={{ touchAction: interactive ? 'none' : 'auto', pointerEvents: interactive ? 'auto' : 'none' }}
      />
      {interactive && (
        <ul className="map-a11y" aria-label="Places on the map" data-testid="map-nodes">
          {listed.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className="map-a11y-node"
                aria-pressed={selected === n.id}
                data-node-id={n.id}
                data-x={n.x}
                data-y={n.y}
                onFocus={() => engine.current?.flyTo(n)}
                onClick={() => {
                  engine.current?.flyTo(n)
                  onSelect?.(n.id)
                }}
              >
                {describe ? describe(n) : n.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
