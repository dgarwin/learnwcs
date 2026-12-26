// Is anyone signed in on this device? Answered from what Firebase Auth leaves
// in the browser, without loading Firebase: a new visitor sees the welcome
// at once instead of after a megabyte of SDK has loaded just to say "nobody".
//
// Firebase keeps the signed-in user under "firebase:authUser:<apiKey>:<app>",
// in IndexedDB (firebaseLocalStorageDb / firebaseLocalStorage) or, failing
// that, localStorage (data/firebase.ts picks those two). When in doubt this
// says yes, and the real client decides.

const PREFIX = 'firebase:authUser:'
const DB = 'firebaseLocalStorageDb'
const STORE = 'firebaseLocalStorage'

function inLocalStorage(): boolean {
  try {
    const ls = (globalThis as { localStorage?: { length: number; key(i: number): string | null } }).localStorage
    if (!ls) return false
    for (let i = 0; i < ls.length; i++) if (ls.key(i)?.startsWith(PREFIX)) return true
  } catch {
    return true
  }
  return false
}

// Just the bits of IndexedDB used here, so this also compiles where there's no DOM (the api's tests import analytics, which imports this).
interface Keys { result: unknown[]; onsuccess: (() => void) | null; onerror: (() => void) | null }
interface Db {
  objectStoreNames: { contains(name: string): boolean }
  transaction(store: string, mode: 'readonly'): { objectStore(name: string): { getAllKeys(): Keys } }
  close(): void
}
interface OpenReq {
  result: Db
  transaction: { abort(): void } | null
  onupgradeneeded: (() => void) | null
  onerror: (() => void) | null
  onblocked: (() => void) | null
  onsuccess: (() => void) | null
}
const idb = () => (globalThis as { indexedDB?: { open(name: string): OpenReq } }).indexedDB

function inIndexedDb(): Promise<boolean> {
  const indexedDB = idb()
  if (!indexedDB) return Promise.resolve(false)
  return new Promise((resolve) => {
    let req: OpenReq
    try {
      req = indexedDB.open(DB)
    } catch {
      return resolve(true)
    }
    req.onupgradeneeded = () => {
      // No such database: nobody has signed in here. Don't leave an empty one behind.
      req.transaction?.abort()
      resolve(false)
    }
    req.onerror = () => resolve(false)
    req.onblocked = () => resolve(true)
    req.onsuccess = () => {
      const db = req.result
      try {
        if (!db.objectStoreNames.contains(STORE)) return resolve(false)
        const keys = db.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys()
        keys.onsuccess = () => resolve(keys.result.some((k) => String(k).startsWith(PREFIX)))
        keys.onerror = () => resolve(true)
      } catch {
        resolve(true)
      } finally {
        db.close()
      }
    }
  })
}

/** False only when this device surely has no signed-in user. */
export async function maybeSignedIn(): Promise<boolean> {
  if (inLocalStorage()) return true
  return inIndexedDb()
}

let wanted: () => void = () => {}
const wantedNow = new Promise<void>((r) => {
  wanted = r
})

/** Firebase has been loaded for real (data/firebase.ts says so): signing up, logging in, the data client. */
export const markFirebaseLoaded = () => wanted()

/**
 * Resolves once Firebase is worth loading for the background watchers
 * (analytics, "opened", account switches): straight away when someone may be
 * signed in here, otherwise once something else has loaded it.
 */
export async function firebaseWorthLoading(): Promise<void> {
  if (await maybeSignedIn()) return
  return wantedNow
}
