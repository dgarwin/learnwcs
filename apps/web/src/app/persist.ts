// Opens fast (task: under a second): the last session's data is kept in
// localStorage and put back into the query cache before the first render, so a
// reopened app shows your Train screen at once, then refreshes it from
// Firestore in the background (the restored data is marked as old, so every
// query refetches on mount). Only your own screens' data is kept, and only
// for the account it was saved for: once Firebase Auth reports another
// account, or none, it is dropped (`forget`).
import type { QueryClient, QueryKey } from '@tanstack/react-query'

const KEY = '8bit:cache:v1'
/** What is kept: the roots of keys in data/hooks.ts. */
const KEPT = new Set(['me', 'library', 'myStats', 'assessments', 'mySessions', 'settings', 'friends', 'world', 'worldExtras', 'blocked', 'myLocation', 'item', 'circuit', 'circuits'])
/** Old data is still better than a spinner, but not after this long. */
const MAX_AGE_MS = 14 * 86_400_000
const MAX_ENTRIES = 300
const MAX_BYTES = 1_000_000

interface Saved {
  uid: string
  savedAt: number
  queries: { key: QueryKey; data: unknown }[]
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function read(store: Storage | null): Saved | null {
  try {
    const s = JSON.parse(store?.getItem(KEY) ?? 'null') as Saved | null
    return s && typeof s.uid === 'string' && Array.isArray(s.queries) ? s : null
  } catch {
    return null
  }
}

/** The uid the kept data belongs to, if any. */
export function cachedUid(store: Storage | null = storage()): string | null {
  return read(store)?.uid ?? null
}

/**
 * Puts the kept data back into `qc`, marked as fetched long ago so each query
 * shows it straight away and refetches. Returns the uid it belongs to.
 */
export function restore(qc: QueryClient, store: Storage | null = storage(), now = Date.now()): string | null {
  const s = read(store)
  if (!s) return null
  if (now - s.savedAt > MAX_AGE_MS) {
    forget(store)
    return null
  }
  for (const q of s.queries) qc.setQueryData(q.key, q.data, { updatedAt: 1 })
  return s.uid
}

/** Drops the kept data (signed out, or another account). */
export function forget(store: Storage | null = storage()): void {
  try {
    store?.removeItem(KEY)
  } catch {
    // Storage full or blocked: nothing kept, nothing to drop.
  }
}

/** What would be kept from `qc` right now, or null when there is no signed-in dancer. */
export function snapshot(qc: QueryClient, now = Date.now()): Saved | null {
  const me = qc.getQueryData<{ id?: string } | null>(['me'])
  if (!me?.id) return null
  const queries: Saved['queries'] = []
  for (const q of qc.getQueryCache().getAll()) {
    if (!KEPT.has(String(q.queryKey[0])) || q.state.status !== 'success' || q.state.data === undefined) continue
    queries.push({ key: q.queryKey, data: q.state.data })
    if (queries.length >= MAX_ENTRIES) break
  }
  return { uid: me.id, savedAt: now, queries }
}

/** Keeps `qc`'s data in storage as it changes (at most once a second, and when the app is hidden). */
export function keep(qc: QueryClient, store: Storage | null = storage()): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    timer = undefined
    const s = snapshot(qc)
    if (!s) return
    try {
      const json = JSON.stringify(s)
      if (json.length > MAX_BYTES) return
      store?.setItem(KEY, json)
    } catch {
      // Storage full or blocked: the app still works, it just opens from the network.
    }
  }
  const soon = () => {
    timer ??= setTimeout(save, 1000)
  }
  const unsub = qc.getQueryCache().subscribe((e) => {
    if (e.type === 'updated' && e.action.type === 'success') soon()
  })
  const onHide = () => {
    if (document.visibilityState === 'hidden') save()
  }
  document.addEventListener('visibilitychange', onHide)
  return () => {
    unsub()
    if (timer) clearTimeout(timer)
    document.removeEventListener('visibilitychange', onHide)
  }
}
