// Picks the DataClient for this build with VITE_DATA=fake|firestore.
// The Firestore client (WS-BE-CORE) does not exist yet, so every choice
// currently gets the in-memory fake.
import type { DataClient } from './client.ts'
import { createFakeClient } from './fake.ts'

export type DataKind = 'fake' | 'firestore'

export function dataKind(env: string | undefined = import.meta.env.VITE_DATA as string | undefined): DataKind {
  return env === 'firestore' ? 'firestore' : 'fake'
}

export function createDataClient(kind: DataKind = dataKind()): DataClient {
  if (kind === 'firestore') {
    console.warn('VITE_DATA=firestore: the Firestore client is not built yet, using the fake client')
  }
  return createFakeClient()
}
