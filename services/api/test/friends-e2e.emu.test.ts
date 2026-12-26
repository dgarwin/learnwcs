// The /friends flow end to end with two emulator users, as the web app runs
// it: each signs in with the Firebase JS SDK, claims a handle through the api,
// saves a profile and an item directly (under the security rules), then B
// adds A. Both sides then read the friendship (Admin SDK) and each other's
// profiles (JS SDK, through the rules). A private drill stays private:
// friends see only what's public.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore'
import { AddFriendRes, SEED, friendshipId } from '@8bit/shared'
import type { ItemDoc } from '@8bit/shared'
import { call, harness, hasEmulator, profileFor, projectId, rand, signUp, uniqueHandle, type Harness, type TestUser } from './emu.ts'

interface Client extends TestUser {
  app: FirebaseApp
  db: Firestore
  handle: string
}

async function client(h: Harness): Promise<Client> {
  const user = await signUp()
  const app = initializeApp({ projectId, apiKey: 'fake-api-key' }, `client-${rand()}`)
  const auth = getAuth(app)
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true })
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':')
  const db = getFirestore(app)
  connectFirestoreEmulator(db, host, Number(port))
  const cred = await signInWithEmailAndPassword(auth, user.email, user.password)
  const idToken = await cred.user.getIdToken()
  const handle = uniqueHandle('e2e')
  const claim = await call(h, 'POST', '/handles/claim', { token: idToken, body: { handle } })
  expect(claim.status).toBe(200)
  // The profile is an owner write, checked by the rules (the handle must be ours).
  await setDoc(doc(db, `users/${user.uid}`), profileFor(handle))
  return { ...user, idToken, app, db, handle }
}

const privateItem = (uid: string): ItemDoc => ({
  owner: { kind: 'user', id: uid }, type: 'drill', title: 'Only me', text: 'anchor!', durationSec: 60, tags: [],
  inStudio: false, visibility: 'private', createdAt: SEED.now,
})

describe.skipIf(!hasEmulator)('/friends end to end (emulator)', () => {
  let h: Harness
  let a: Client
  let b: Client
  beforeAll(async () => {
    h = harness()
    ;[a, b] = await Promise.all([client(h), client(h)])
    await setDoc(doc(a.db, `items/it_${a.uid}`), privateItem(a.uid))
    await setDoc(doc(b.db, `items/it_${b.uid}`), privateItem(b.uid))
  })
  afterAll(async () => {
    await Promise.all([a, b].filter(Boolean).map((c) => deleteApp(c.app)))
    await h?.close()
  })

  it('before: neither can read the other\'s profile or private drill', async () => {
    await expect(getDoc(doc(b.db, `items/it_${a.uid}`))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(getDoc(doc(a.db, `users/${b.uid}`))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('B adds A by handle; the friendship exists once, for both sides', async () => {
    const res = await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'link' } })
    expect(res.status).toBe(200)
    const body = AddFriendRes.parse(await res.json())
    expect(body).toMatchObject({ created: true, friend: { uid: a.uid, handle: a.handle } })
    const id = friendshipId(a.uid, b.uid)
    const snap = await h.db.doc(`friendships/${id}`).get()
    expect(snap.data()).toMatchObject({ via: 'link' })
    expect([snap.get('a'), snap.get('b')].sort()).toEqual([a.uid, b.uid].sort())
    // Both sides can read it through the rules, too.
    expect((await getDoc(doc(a.db, `friendships/${id}`))).exists()).toBe(true)
    expect((await getDoc(doc(b.db, `friendships/${id}`))).exists()).toBe(true)
  })

  it('after: each reads the other\'s profile, but a private drill is still only theirs', async () => {
    await expect(getDoc(doc(b.db, `items/it_${a.uid}`))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(getDoc(doc(a.db, `items/it_${b.uid}`))).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await getDoc(doc(a.db, `users/${b.uid}`))).get('handle')).toBe(b.handle)
    expect((await getDoc(doc(b.db, `users/${a.uid}`))).get('handle')).toBe(a.handle)
  })

  it('a third user still cannot read them', async () => {
    const c = await client(h)
    try {
      await expect(getDoc(doc(c.db, `items/it_${a.uid}`))).rejects.toMatchObject({ code: 'permission-denied' })
    } finally {
      await deleteApp(c.app)
    }
  })
})
