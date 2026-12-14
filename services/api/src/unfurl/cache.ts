// The unfurl cache: unfurlCache/{sha256(url)} in Firestore, kept 7 days.
import { createHash } from 'node:crypto'
import { UnfurlCacheDoc } from '@8bit/shared'
import type { z } from 'zod'

/** One unfurlCache document (the shared package exports the schema only). */
export type UnfurlCacheEntry = z.infer<typeof UnfurlCacheDoc>

export const CACHE_TTL_MS = 7 * 24 * 3600 * 1000

/** Where unfurl results are kept. Values are `unfurlCache` documents. */
export interface UnfurlCache {
  get(key: string): Promise<UnfurlCacheEntry | null>
  set(key: string, value: UnfurlCacheEntry): Promise<void>
}

/** The document id for a (normalised) URL: hex sha256. */
export const cacheKey = (url: string) => createHash('sha256').update(url).digest('hex')

/** True while a cached entry is younger than the TTL. */
export function isFresh(doc: UnfurlCacheEntry, now: Date, ttlMs = CACHE_TTL_MS): boolean {
  const at = Date.parse(doc.fetchedAt)
  return Number.isFinite(at) && now.getTime() - at < ttlMs && now.getTime() - at >= -60_000
}

/** An in-memory cache, for tests and local runs. */
export function memoryUnfurlCache(): UnfurlCache & { store: Map<string, UnfurlCacheEntry> } {
  const store = new Map<string, UnfurlCacheEntry>()
  return {
    store,
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value)
    },
  }
}

/**
 * The parts of a firebase-admin `Firestore` this adapter uses, so the api
 * doesn't need firebase-admin to type-check this module. Pass `getFirestore()`.
 */
export interface FirestoreLike {
  collection(path: string): {
    doc(id: string): {
      get(): Promise<{ exists: boolean; data(): unknown }>
      set(data: Record<string, unknown>): Promise<unknown>
    }
  }
}

/**
 * Firestore-backed cache at unfurlCache/{sha256(url)}. Entries older than 7 days
 * (by `fetchedAt`) read as misses and are overwritten on the next unfurl; a
 * document that no longer matches the schema reads as a miss too.
 */
export function firestoreUnfurlCache(db: FirestoreLike, opts: { now?: () => Date; ttlMs?: number } = {}): UnfurlCache {
  const now = opts.now ?? (() => new Date())
  const col = () => db.collection('unfurlCache')
  return {
    async get(key) {
      const snap = await col().doc(key).get()
      if (!snap.exists) return null
      const parsed = UnfurlCacheDoc.safeParse(snap.data())
      if (!parsed.success || !isFresh(parsed.data, now(), opts.ttlMs)) return null
      return parsed.data
    },
    async set(key, value) {
      await col().doc(key).set(UnfurlCacheDoc.parse(value))
    },
  }
}
