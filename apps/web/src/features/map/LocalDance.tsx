import { useState } from 'react'
import { useFindLocalDance } from '../../data/hooks.ts'
import { currentPosition } from '../social/data.ts'

const HIDE = 'local-dance-hidden'

/**
 * "Find your local dance", at the bottom of the map until you have a place.
 * One tap asks the phone where it is, once; the nearest dance joins your map
 * and becomes your home scene. Where you are is not kept.
 */
export function LocalDance() {
  const find = useFindLocalDance()
  const [note, setNote] = useState<string | null>(null)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE) === '1'
    } catch {
      return false
    }
  })
  if (hidden) return null

  const go = async () => {
    setNote(null)
    try {
      const at = await currentPosition()
      const res = await find.mutateAsync(at)
      setNote(res.found ? `${res.found.event.name} is on your map.` : 'No dances near you yet. Scan a poster at your next dance to add it.')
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
      <p className="map-local-text">We’ll ask where you are once to put the nearest dance on your map. We don’t keep your location.</p>
      <button type="button" className="btn btn-primary btn-block" onClick={() => void go()} disabled={find.isPending} data-testid="local-dance-go">
        {find.isPending ? 'Looking…' : 'Use my location'}
      </button>
      <p className="map-card-status" role="status">{note}</p>
    </section>
  )
}
