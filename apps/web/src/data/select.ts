// Picks the DataClient for this build with VITE_DATA=fake|firestore.
// The Firestore client (and Firebase with it) is loaded with a dynamic
// import on first use, so the fake build never downloads Firebase.
import type { DataClient } from './client.ts'
import { createFakeClient } from './fake.ts'
import { maybeSignedIn } from './storedSession.ts'

export type DataKind = 'fake' | 'firestore'

export function dataKind(env: string | undefined = import.meta.env.VITE_DATA as string | undefined): DataKind {
  return env === 'firestore' ? 'firestore' : 'fake'
}

/**
 * A DataClient whose every method first loads the real client, once. With
 * `signedOut`, `me()` asks it first: when it says nobody is signed in on
 * this device (and nothing has loaded the client yet), `me()` is null
 * without loading anything.
 */
export function lazyClient(load: () => Promise<DataClient>, signedOut?: () => Promise<boolean>): DataClient {
  let real: Promise<DataClient> | undefined
  return new Proxy({} as DataClient, {
    get(_, name) {
      if (typeof name !== 'string' || name === 'then') return undefined
      return async (...args: unknown[]) => {
        if (name === 'me' && !real && signedOut && (await signedOut()) && !real) return null
        real ??= load()
        const c = await real
        const fn = (c as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name]
        return fn.apply(c, args)
      }
    },
  })
}

export function createDataClient(kind: DataKind = dataKind()): DataClient {
  if (kind === 'firestore') {
    return lazyClient(() => import('./firestore.ts').then((m) => m.createFirestoreClient()), async () => !(await maybeSignedIn()))
  }
  return createFakeClient()
}
