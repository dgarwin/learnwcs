// Settings › Smart collection: which way it leans, remembered on this device.
import { useSyncExternalStore } from 'react'
import { SMART_PREFER_KEY, type SmartPrefer } from '../library/assess.ts'

const listeners = new Set<() => void>()
const read = (): SmartPrefer => {
  try {
    return localStorage.getItem(SMART_PREFER_KEY) === 'stale' ? 'stale' : 'recent'
  } catch {
    return 'recent'
  }
}

export function setSmartPrefer(p: SmartPrefer): void {
  try {
    localStorage.setItem(SMART_PREFER_KEY, p)
  } catch {
    // Private mode: it lasts until you leave.
  }
  for (const l of listeners) l()
}

export function useSmartPrefer(): SmartPrefer {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, read, () => 'recent')
}
