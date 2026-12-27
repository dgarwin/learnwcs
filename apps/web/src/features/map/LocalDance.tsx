import { useState } from 'react'
import { LOCAL_RADIUS_M } from '@8bit/shared'
import type { LocalRes } from '@8bit/shared'
import { useGiveLocation, useHasLocation } from '../settings/here.ts'

const HIDE = 'local-dance-hidden'

function localNote(res: LocalRes): string {
  if (res.found) return `${res.found.event.name} is on your map.`
  const add = 'Scan a poster at your next dance to add it.'
  if (!res.nearest) return `We don’t know any dances yet. ${add}`
  return `No dances we know of within ${LOCAL_RADIUS_M / 1000} km. The closest is ${res.nearest.name}, ${res.nearest.km.toLocaleString()} km away. ${add}`
}

/**
 * "Find your local dance", at the bottom of the map until you have a place
 * or have given your location (here or in Settings › Location). One tap asks
 * the phone where it is, once: the nearest dance joins your map and becomes
 * your home scene, and your area (about 40 km wide) is set for the Local
 * board. Once given, the card doesn't come back, found or not.
 */
export function LocalDance() {
  const give = useGiveLocation()
  const given = useHasLocation()
  const [note, setNote] = useState<string | null>(null)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE) === '1'
    } catch {
      return false
    }
  })
  // Already given: say what was found this time, and never ask again.
  if (hidden || (given && !note)) return null

  const go = async () => {
    setNote(null)
    try {
      const { label, local } = await give.fromPhone()
      setNote(local ? localNote(local) : `Saved: ${label}.`)
    } catch (e) {
      setNote(e instanceof Error && e.message ? e.message : 'We couldn’t find your location just now. Try again in a moment.')
    }
  }
  const hide = () => {
    setHidden(true)
    try {
      localStorage.setItem(HIDE, '1')
    } catch {
      /* fine: hidden for now */
    }
  }

  return (
    <section className="map-since-card map-local" aria-labelledby="map-local-h" data-testid="local-dance">
      <div className="row">
        <h2 id="map-local-h" className="grow map-since-h">Find your local dance</h2>
        <button type="button" className="map-card-close" aria-label="Hide find your local dance" onClick={hide}>×</button>
      </div>
      {!note && (
        <>
          <p className="map-local-text">We’ll ask where you are once, to put the nearest dance on your map and your Local board. We keep only an area about 40 km wide.</p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => void go()} disabled={give.busy} data-testid="local-dance-go">
            {give.busy ? 'Looking…' : 'Use my location'}
          </button>
        </>
      )}
      <p className="map-card-status" role="status">{note}</p>
    </section>
  )
}
