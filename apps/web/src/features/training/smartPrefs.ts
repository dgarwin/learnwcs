// Smart practice's settings (Settings > Smart practice), kept on this device:
// how many drills it lists from your library and from Discover, and which it
// puts first (how they felt, and whether you did them this month).
import { useCallback, useSyncExternalStore } from 'react'
import type { Assessment } from '@8bit/shared'

/** Done in the last month, or not. */
export type SmartAge = 'month' | 'older'

export interface SmartPrefs {
  /** Library drills listed: 1 to 8. */
  library: number
  /** Discover drills listed: 0 to 5. */
  discover: number
  /** Drills that felt like this come first. */
  difficulty: Assessment
  /** Drills done in the last month come first, or ones not. */
  age: SmartAge
}

export const SMART_PREFS_KEY = '8bit.smartPrefs'
export const DEFAULT_SMART_PREFS: SmartPrefs = { library: 4, discover: 1, difficulty: 'right', age: 'month' }
export const LIBRARY_MIN = 1
export const LIBRARY_MAX = 8
export const DISCOVER_MIN = 0
export const DISCOVER_MAX = 5

const listeners = new Set<() => void>()
let cache: { raw: string | null; prefs: SmartPrefs } | null = null

const count = (v: unknown, min: number, max: number, d: number) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v as number)) : d)

export function readSmartPrefs(): SmartPrefs {
  let raw: string | null = null
  // Storage can be missing or refused (private modes, a page being torn down): the defaults then.
  try { raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SMART_PREFS_KEY) } catch { raw = null }
  if (cache && cache.raw === raw) return cache.prefs
  let prefs = DEFAULT_SMART_PREFS
  try {
    const p = raw ? (JSON.parse(raw) as Partial<Record<keyof SmartPrefs, unknown>>) : {}
    const d = DEFAULT_SMART_PREFS
    prefs = {
      library: count(p.library, LIBRARY_MIN, LIBRARY_MAX, d.library),
      discover: count(p.discover, DISCOVER_MIN, DISCOVER_MAX, d.discover),
      difficulty: p.difficulty === 'easy' || p.difficulty === 'hard' || p.difficulty === 'right' ? p.difficulty : d.difficulty,
      age: p.age === 'older' || p.age === 'month' ? p.age : d.age,
    }
  } catch {
    // A broken value: the defaults.
  }
  cache = { raw, prefs }
  return prefs
}

export function writeSmartPrefs(next: SmartPrefs): void {
  try { localStorage.setItem(SMART_PREFS_KEY, JSON.stringify(next)) } catch { /* not kept; this visit still uses it */ }
  cache = { raw: JSON.stringify(next), prefs: next }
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
