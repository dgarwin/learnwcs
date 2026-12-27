// /settings/location: where you are for the Local board (everyone within 100
// miles). Opt in: use the phone's location once, or pick a dance near you.
// Either also puts your local dance on the Friends map (here.ts), so the app
// doesn't ask again there.
// Only a 4-character geohash is kept (a cell about 20 by 40 km), never where
// you are exactly, and only you can see it.
import { useEffect, useState } from 'react'
import { shownLabel, UNNAMED } from './area.ts'
import { useGiveLocation } from './here.ts'
import { useDances, useMe, useMyLocation, useSaveMe, useSetLocation } from '../../data/hooks.ts'
import type { Dance } from '../../data/client.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import '../block/block.css'

export function Location() {
  const me = useMe()
  const loc = useMyLocation()
  const dances = useDances()
  const set = useSetLocation()
  const give = useGiveLocation()
  const saveMe = useSaveMe()
  const [note, setNote] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)
  const busy = set.isPending || give.busy || looking

  const done = (label: string) => setNote(`Saved: ${label}. Your Local board fills in within the hour.`)
  const nearMe = async () => {
    setNote(null)
    setLooking(true)
    try {
      const { label } = await give.fromPhone()
      done(label)
    } catch (e) {
      setNote(e instanceof Error && e.message ? e.message : 'We couldn’t find your location just now. Try again in a moment.')
    } finally {
      setLooking(false)
    }
  }
  const pick = async (d: Dance) => {
    setNote(null)
    try {
      const label = `Near ${d.name}`
      await give.fromCell(d.geohash4, label)
      // Your studio's scene follows the dance you picked.
      if (me.data && me.data.homeScene !== d.scene) saveMe.mutate({ homeScene: d.scene })
      done(label)
    } catch {
      setNote('That didn’t save. Try again in a moment.')
    }
  }
  const clear = async () => {
    setNote(null)
    try {
      await set.mutateAsync(null)
      setNote('Removed. You’re off every Local board within the hour.')
    } catch {
      setNote('That didn’t save. Try again in a moment.')
    }
  }

  const current = loc.data
  // Saved before places had names: keep the name we can now give it.
  const upgrade = current && current.label === UNNAMED && shownLabel(current) !== UNNAMED ? shownLabel(current) : undefined
  const mutateSet = set.mutate
  useEffect(() => {
    if (current && upgrade) mutateSet({ geohash4: current.geohash4, label: upgrade })
  }, [current, upgrade, mutateSet])
  return (
    <Screen name="settings-location" title="Location" back="/settings">
      <p className="muted">For your Local board: dancers within 100 miles of you. Off until you set it.</p>
      <Status loading={me.isPending || loc.isPending} error={me.error ?? loc.error} />
      {me.data && !loc.isPending && (
        <div className="card stack" style={{ gap: 2 }} data-testid="location-current">
          <b>{current ? shownLabel(current) : 'Not set'}</b>
          <small className="muted">{current ? 'Kept only as an area about 40 km wide. Only you see it.' : 'Your Local board stays empty until you set a location.'}</small>
        </div>
      )}
      <button type="button" className="btn btn-primary btn-block" onClick={() => void nearMe()} disabled={busy || !me.data} data-testid="location-near-me">
        {looking ? 'Looking…' : 'Use my location'}
      </button>
      <small className="muted">We ask the phone once. We don’t keep where you are exactly.</small>
      {(dances.data ?? []).length > 0 && (
        <>
          <h2 className="rk-board-h" id="dances-h">Or near a dance</h2>
          <ul className="list lx-menu" role="radiogroup" aria-labelledby="dances-h" data-testid="dance-list">
            {dances.data!.map((d) => {
              const on = !!current && current.label === `Near ${d.name}` && current.geohash4 === d.geohash4
              return (
                <li key={d.id}>
                  <button type="button" role="radio" aria-checked={on} className="list-row" style={{ width: '100%', textAlign: 'left' }} disabled={busy} onClick={() => void pick(d)} data-testid={`dance-${d.id}`}>
                    <span className="grow stack" style={{ gap: 2 }}>
                      <b>{d.name}</b>
                      <small className="muted">{d.venue}</small>
                    </span>
                    {on && <span aria-hidden="true">✓</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {current && (
        <button type="button" className="btn btn-block" onClick={() => void clear()} disabled={busy} data-testid="location-clear">
          Remove my location
        </button>
      )}
      <p role="status" className="muted" data-testid="location-note">{note}</p>
    </Screen>
  )
}
