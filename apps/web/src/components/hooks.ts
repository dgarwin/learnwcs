import { useEffect, useRef, useState } from 'react'
import { groove } from '../audio/engine'

/** Re-render on every animation frame while `active`. Returns a timestamp in seconds. */
export function useFrame(active = true): number {
  const [t, setT] = useState(() => performance.now() / 1000)
  useEffect(() => {
    if (!active) return
    let id = requestAnimationFrame(function loop(now) {
      setT(now / 1000)
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [active])
  return t
}

/** Stop the groove when the component using it goes away. */
export function useStopGrooveOnUnmount() {
  useEffect(() => () => groove.stop(), [])
}

/** Keep the screen awake while `active`, where the browser allows it. */
export function useWakeLock(active: boolean) {
  const lock = useRef<WakeLockSentinel | null>(null)
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let gone = false
    navigator.wakeLock
      .request('screen')
      .then((l) => {
        if (gone) void l.release()
        else lock.current = l
      })
      .catch(() => {})
    return () => {
      gone = true
      void lock.current?.release().catch(() => {})
      lock.current = null
    }
  }, [active])
}

export function buzz(ms = 12) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not supported (iOS) */
  }
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Smooth 0..1 ramp while t travels from a to b. */
export const seg = (t: number, a: number, b: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
