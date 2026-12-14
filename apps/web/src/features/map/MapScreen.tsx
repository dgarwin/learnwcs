import { useState } from 'react'
import { Link } from 'react-router'
import type { WorldNode } from '../../data/client.ts'
import { useWorld } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'
import { KIND_COLOR, nodeHref } from './nodeHref.ts'

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'friends', label: 'Friends', test: (n: WorldNode) => n.kind === 'friend' || n.kind === 'me' },
  { id: 'events', label: 'Events', test: (n: WorldNode) => n.kind === 'event' },
  { id: 'coaches', label: 'Coaches', test: (n: WorldNode) => n.kind === 'coach' },
] as const

/** S10. World map. A grid placeholder: WS-MAP replaces it with MapRenderer. */
export function MapScreen() {
  const world = useWorld()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const test = FILTERS.find((f) => f.id === filter)!.test
  return (
    <Screen name="map" title="World map" hideTitle>
      <Link to="/map/search" className="input row" style={{ textDecoration: 'none', color: 'var(--muted)' }}>
        Search people, studios, events
      </Link>
      <div className="row" role="group" aria-label="Show" style={{ gap: 8 }}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <Status loading={world.isPending} error={world.error} />
      <ul className="map-grid" data-testid="map-nodes">
        {world.data?.nodes.filter(test).map((n) => (
          <li key={n.id}>
            <Link to={nodeHref(n)} className={`map-node${n.isNew ? ' is-new' : ''}`}>
              {n.sprite ? <SpriteBox look={n.sprite} size={44} /> : <span style={{ width: 32, height: 32, background: KIND_COLOR[n.kind], borderRadius: 4 }} />}
              {n.name}
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/find" className="btn btn-block">Find others nearby</Link>
    </Screen>
  )
}
