import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { WorldNode } from '../../data/client.ts'
import { useEvent, useFriends, useProfile } from '../../data/hooks.ts'
import { Status } from '../../ui/Screen.tsx'
import { MapRenderer } from '../../pixel/MapRenderer.tsx'
import { eventTime } from '@8bit/shared'
import { fuzzyFilter } from './fuzzy.ts'
import { KIND_COLOR, KIND_LABEL } from './nodeHref.ts'
import { mapLink, useMapWorld } from './useMapWorld.ts'
import './map.css'

const MAX_RESULTS = 8

/** S11. Map search: a fuzzy match over the names on your map. Tapping a result flies the map there. */
export function MapSearch() {
  const { world, layout, isPending, error, keep } = useMapWorld()
  const friends = useFriends()
  const [q, setQ] = useState('')
  const needle = q.trim()
  const catchphrases = useMemo(() => new Map((friends.data ?? []).map((f) => [f.id, f.catchphrase])), [friends.data])
  const hits = useMemo(
    () => (needle.length >= 2 ? fuzzyFilter(needle, world?.nodes ?? [], (n) => n.name).slice(0, MAX_RESULTS) : []),
    [needle, world],
  )
  // Anyone by their exact handle, in your world or not: their page is where you add them.
  const handle = needle.replace(/^@/, '').toLowerCase()
  const person = useProfile(/^[a-z0-9_]{3,20}$/.test(handle) ? handle : '')
  const stranger = person.data && !(world?.nodes ?? []).some((n) => n.id === person.data!.uid) ? person.data : null
  const regions = useMemo(
    () => (needle.length >= 2 && layout ? fuzzyFilter(needle, layout.regions, (r) => r.label) : []),
    [needle, layout],
  )

  return (
    <main className="map-screen map-search" data-testid="screen-map-search">
      <h1 className="sr-only">Map search</h1>
      {layout && (
        <div className="map-backdrop" aria-hidden="true">
          <MapRenderer nodes={layout.nodes} edges={layout.roads} regions={layout.regions} island={layout.island} bounds={layout.bounds} meId={layout.meId} interactive={false} />
        </div>
      )}
      <div className="map-top">
        <div className="row" style={{ gap: 8 }}>
          <label htmlFor="map-q" className="sr-only">Search the map</label>
          <input
            id="map-q" className="input grow map-q" type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Name or @handle" autoComplete="off" autoFocus
          />
          <Link to={mapLink('/friends', keep)} className="map-cancel">Cancel</Link>
        </div>
        <Status loading={isPending} error={error} />
        {(hits.length > 0 || regions.length > 0 || stranger) && (
          <ul className="map-results" data-testid="map-search-results">
            {hits.map((n) => (
              <li key={n.id}>
                <Link to={mapLink('/friends', keep, { focus: n.id })} className="map-result" data-node-id={n.id}>
                  <span className="map-swatch" style={{ background: KIND_COLOR[n.kind] }} />
                  <span className="stack grow" style={{ gap: 0 }}>
                    <b>{n.name}</b>
                    <ResultDetail node={n} catchphrase={catchphrases.get(n.id)} />
                  </span>
                </Link>
              </li>
            ))}
            {stranger && (
              <li>
                <Link to={`/u/${stranger.handle}`} className="map-result" data-testid="map-search-person">
                  <span className="map-swatch" style={{ background: KIND_COLOR.friend }} />
                  <span className="stack grow" style={{ gap: 0 }}>
                    <b>{stranger.displayName}</b>
                    <span className="map-result-sub">@{stranger.handle} · not in your world yet</span>
                  </span>
                </Link>
              </li>
            )}
            {regions.map((r) => (
              <li key={r.id} className="map-result map-result-locked">
                <span className="map-swatch map-swatch-locked" />
                <span className="stack grow" style={{ gap: 0 }}>
                  <b>{r.label}</b>
                  <span className="map-result-sub">Region · coming soon</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {needle.length >= 2 && hits.length === 0 && regions.length === 0 && !stranger && world && !person.isFetching && (
          <p className="map-hint">Nothing called “{needle}” yet. To find someone new, type their exact handle.</p>
        )}
        {needle.length < 2 && <p className="map-hint">Type a name, or someone’s handle to find them.</p>}
        {hits.length > 0 && <p className="map-hint">Tap a result to fly the map there.</p>}
      </div>
    </main>
  )
}

function ResultDetail({ node, catchphrase }: { node: WorldNode; catchphrase?: string }) {
  const event = useEvent(node.kind === 'event' && node.ref?.kind === 'event' ? node.ref.id : '')
  let extra = ''
  if (catchphrase) extra = ` · “${catchphrase}”`
  else if (event.data) extra = ` · ${eventTime.label(event.data)}`
  return <span className="map-result-sub">{KIND_LABEL[node.kind]}{extra}</span>
}
