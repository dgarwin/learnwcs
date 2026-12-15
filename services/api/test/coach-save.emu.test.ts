// WS-MAP: the admin-set coach flag survives the web client's saveMe (which
// writes the whole profile), and the rules still refuse a client setting it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, doc, initializeFirestore, updateDoc } from 'firebase/firestore'
import { SEED } from '@8bit/shared'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('coach flag through the web client (emulator)', () => {
  let h: Harness
  let app: FirebaseApp
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    if (app) await deleteApp(app)
    await h?.close()
  })

  it('saveMe keeps coach: true, and a client cannot clear or set it', async () => {
    const u = await signUp()
    app = initializeApp({ projectId, apiKey: 'fake-api-key' }, `coach-${rand()}`)
    const auth = getAuth(app)
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true })
    const db = initializeFirestore(app, { ignoreUndefinedProperties: true })
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':')
    connectFirestoreEmulator(db, host, Number(port))
    await signInWithEmailAndPassword(auth, u.email, u.password)
    const client = createFirestoreClient({
      auth, db, apiBase: '/api', now: () => new Date(SEED.now),
      fetch: (async (url: string, init?: RequestInit) => h.app.request(url, init)) as typeof fetch,
    })
    const handle = uniqueHandle('coach')
    await client.claimHandle(handle)
    const saved = await client.saveMe({ handle, displayName: 'Coach Test' })
    expect(saved.coach).toBeUndefined()
    await expect(updateDoc(doc(db, `users/${u.uid}`), { coach: true })).rejects.toMatchObject({ code: 'permission-denied' })

    // An admin makes them a coach; editing the studio keeps it.
    await h.db.doc(`users/${u.uid}`).update({ coach: true })
    const edited = await client.saveMe({ catchphrase: 'Frame first', studio: { room: 'loft' } })
    expect(edited.coach).toBe(true)
    expect((await h.db.doc(`users/${u.uid}`).get()).data()).toMatchObject({ coach: true, catchphrase: 'Frame first' })
    await expect(updateDoc(doc(db, `users/${u.uid}`), { coach: false })).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
