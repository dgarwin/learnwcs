// Friends opens in under a second (task): once the app has settled after
// opening, fetch the map's code and your world in the background, so tapping
// Friends finds both ready. Run once per page, when the browser is idle.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useDataClient } from '../data/context.ts'
import { keys } from '../data/hooks.ts'

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 3000 })
  else setTimeout(fn, 1200)
}

let warmed = false

export function WarmUp() {
  const qc = useQueryClient()
  const client = useDataClient()
  useEffect(() => {
    if (warmed) return
    warmed = true
    idle(() => {
      void import('../features/map/MapScreen.tsx').catch(() => {})
      // A minute fresh: the tap a moment later uses this rather than asking again.
      void qc.prefetchQuery({ queryKey: keys.world(), queryFn: () => client.world(), staleTime: 60_000 })
      void qc.prefetchQuery({ queryKey: keys.worldExtras(), queryFn: () => client.worldExtras(), staleTime: 60_000 })
    })
  }, [qc, client])
  return null
}
