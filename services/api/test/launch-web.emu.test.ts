// WS-LAUNCH: the web app's Firestore DataClient against the emulators and this
// api in-process: block, the Blocked list, unblock, share ids, App Check in
// production mode (header from the client), and deleting the account.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { SEED } from '@8bit/shared'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { createApp } from '../src/app.ts'
import { harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('WS-LAUNCH web client (emulator)', () => {
  let h: Harness
  const apps: FirebaseApp[] = []

  async function signedIn(app: { request: (u: string, i?: RequestInit) => Response | Promise<Response> }, headers?: () => Promise<Record<string, string>>) {
    const u = await signUp()
    const fb = initializeApp({ projectId, apiKey: 'fake-api-key' }, `lw-${rand()}`)
    apps.push(fb)
    const auth = getAuth(fb)
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true })
    const db = initializeFirestore(fb, { ignoreUndefinedProperties: true })
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':')
    connectFirestoreEmulator(db, host, Number(port))
    await signInWithEmailAndPassword(auth, u.email, u.password)
    const client = createFirestoreClient({
      auth, db, apiBase: '/api', now: () => new Date(SEED.now), apiHeaders: headers ?? (async () => ({})),
      fetch: (async (url: string, init?: RequestInit) => app.request(url, init)) as typeof fetch,
    })
    const handle = uniqueHandle('lw')
    await client.claimHandle(handle)
    await client.saveMe({ handle, displayName: `D ${handle}` })
    return { uid: u.uid, handle, client, auth }
  }

  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await Promise.all(apps.map((a) => deleteApp(a)))
    await h?.close()
  })

  it('blocks, lists, unblocks; a blocked friend is gone from friends()', async () => {
    const a = await signedIn(h.app)
    const b = await signedIn(h.app)
    await a.client.addFriend({ handle: b.handle, via: 'qr' })
    expect((await a.client.friends()).map((f) => f.id)).toEqual([b.uid])
    await a.client.block(b.uid)
    expect(await a.client.friends()).toEqual([])
    expect(await a.client.user(b.uid)).toBeNull() // the rules hide them now
    expect((await a.client.blocked()).map((p) => p.handle)).toEqual([b.handle])
    await expect(b.client.addFriend({ handle: a.handle, via: 'qr' })).rejects.toMatchObject({ code: 'forbidden' })
    await a.client.unblock(b.uid)
    expect(await a.client.blocked()).toEqual([])
  })

  it('gets an opaque share key', async () => {
    const a = await signedIn(h.app)
    const key = await a.client.shareBoardKey()
    expect(key).toMatch(/^sb[0-9a-f]{32}$/)
    expect(await a.client.shareBoardKey()).toBe(key)
  })

  it('sends the App Check header the api requires in production mode', async () => {
    const prod = createApp({
      db: h.db, auth: adminAuth(h.admin), log: () => {}, now: () => new Date(SEED.now), requireAppCheck: true,
      appCheck: { verifyToken: async (t) => { if (t !== 'attested') throw new Error('no') } },
    })
    const good = await signedIn(prod, async () => ({ 'X-Firebase-AppCheck': 'attested' }))
    expect(await good.client.blocked()).toEqual([])
    await expect(signedIn(prod)).rejects.toMatchObject({ code: 'unauthenticated' })
  })

  it('deletes the account and signs out', async () => {
    const a = await signedIn(h.app)
    await a.client.deleteAccount()
    expect(a.auth.currentUser).toBeNull()
    expect((await h.db.doc(`users/${a.uid}`).get()).exists).toBe(false)
    expect((await h.db.doc(`handles/${a.handle}`).get()).exists).toBe(false)
  })
})
