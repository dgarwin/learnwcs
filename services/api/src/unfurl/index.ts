// WS-INT: POST /unfurl. Mount with
//   app.route('/', createUnfurlRoute(defaultUnfurlDeps(getFirestore())))
// after the auth middleware that sets `uid`.
import { firestoreUnfurlCache, type FirestoreLike } from './cache.ts'
import { createPinnedFetch, systemLookup } from './transport.ts'
import type { UnfurlDeps } from './unfurl.ts'

export { createUnfurlRoute, type UnfurlEnv } from './route.ts'
export { unfurl, type UnfurlDeps } from './unfurl.ts'
export { cacheKey, CACHE_TTL_MS, firestoreUnfurlCache, isFresh, memoryUnfurlCache, type FirestoreLike, type UnfurlCache, type UnfurlCacheEntry } from './cache.ts'
export { checkUrl, isBlockedIp, guardedFetch, UnfurlError, MAX_BYTES, MAX_REDIRECTS, TIMEOUT_MS, type FetchLike, type Lookup } from './ssrf.ts'
export { createPinnedFetch, systemLookup } from './transport.ts'
export { matchProvider, normalizeUrl } from './providers.ts'

/** Production deps: pinned node fetch, system DNS, the Firestore cache, the wall clock. */
export function defaultUnfurlDeps(db: FirestoreLike): UnfurlDeps {
  return { fetch: createPinnedFetch(), lookup: systemLookup, cache: firestoreUnfurlCache(db), now: () => new Date() }
}
