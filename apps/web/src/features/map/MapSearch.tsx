import { useState } from 'react'
import { Link } from 'react-router'
import { useWorld } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { KIND_COLOR, KIND_LABEL, nodeHref } from './nodeHref.ts'

/** S11. Map search: client-side match over node names. */
export function MapSearch() {
  const world = useWorld()
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const hits = (world.data?.nodes ?? []).filter((n) => n.kind !== 'metro' && (!needle || n.name.toLowerCase().includes(needle)))
  return (
    <Screen name="map-search" title="Map search" hideTitle>
      <div className="row" style={{ gap: 8 }}>
        <label htmlFor="map-q" className="sr-only">Search the map</label>
        <input id="map-q" className="input grow" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, studios, events" autoComplete="off" />
        <Link to="/map" className="btn" style={{ border: 0, background: 'none' }}>Cancel</Link>
      </div>
      <Status loading={world.isPending} error={world.error} />
      <ul className="list" data-testid="map-search-results">
        {hits.map((n) => (
          <li key={n.id}>
            <Link to={nodeHref(n)} className="list-row">
              <span style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 4, background: KIND_COLOR[n.kind] }} />
              <span className="stack grow" style={{ gap: 0 }}>
                <b>{n.name}</b>
                <span className="muted" style={{ fontSize: 14 }}>{KIND_LABEL[n.kind]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {needle && hits.length === 0 && <p className="muted">Nothing called “{q}” in your world yet.</p>}
    </Screen>
  )
}
