// Smart practice's settings (Settings > Smart practice), kept on this device:
// how many drills are ticked to start, and where the drills come from.
import { useCallback, useSyncExternalStore } from 'react'

export type SmartFrom = 'ask' | 'library' | 'discover'
export interface SmartPrefs {
  /** Drills ticked to start: 1 to 5. */
  picks: number
  /** Ask each time, or always your library, or always new drills. */
  from: SmartFrom
}

export const SMART_PREFS_KEY = '8bit.smartPrefs'
export const DEFAULT_SMART_PREFS: SmartPrefs = { picks: 3, from: 'ask' }
export const PICKS_MIN = 1
export const PICKS_MAX = 5

const listeners = new Set<() => void>()
let cache: { raw: string | null; prefs: SmartPrefs } | null = null

export function readSmartPrefs(): SmartPrefs {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SMART_PREFS_KEY)
  if (cache && cache.raw === raw) return cache.prefs
  let prefs = DEFAULT_SMART_PREFS
  try {
    const p = raw ? (JSON.parse(raw) as Partial<SmartPrefs>) : {}
    const picks = Number.isInteger(p.picks) ? Math.min(PICKS_MAX, Math.max(PICKS_MIN, p.picks as number)) : DEFAULT_SMART_PREFS.picks
    const from = p.from === 'library' || p.from === 'discover' ? p.from : 'ask'
    prefs = { picks, from }
  } catch {
    // A broken value: the defaults.
  }
  cache = { raw, prefs }
  return prefs
}

export function writeSmartPrefs(next: SmartPrefs): void {
  localStorage.setItem(SMART_PREFS_KEY, JSON.stringify(next))
  for (const l of listeners) l()
}

export function useSmartPrefs(): [SmartPrefs, (p: Partial<SmartPrefs>) => void] {
  const prefs = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    readSmartPrefs,
    () => DEFAULT_SMART_PREFS,
  )
  const set = useCallback((p: Partial<SmartPrefs>) => writeSmartPrefs({ ...readSmartPrefs(), ...p }), [])
  return [prefs, set]
}
