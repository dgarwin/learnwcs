// WS-STUDIO: the web Firestore DataClient's content methods against the
// emulators. A makes a drill public; B reads it and saves it to B's library;
// non-friend C can't read a friends-only item or save it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { ItemDoc, SEED } from '@8bit/shared'
import type { DataClient } from '../../../apps/web/src/data/client.ts'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('WS-STUDIO content through the Firestore DataClient (emulator)', () => {
  let h: Harness
  const apps: FirebaseApp[] = []

  async function dancer(name: string): Promise<{ uid: string; handle: string; client: DataClient }> {
    const u = await signUp()
    const app = initializeApp({ projectId, apiKey: 'fake-api-key' }, `studio-${rand()}`)
    apps.push(app)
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
    const handle = uniqueHandle('st')
    await client.claimHandle(handle)
    await client.saveMe({ handle, displayName: name })
    return { uid: u.uid, handle, client }
  }

  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await Promise.all(apps.map((a) => deleteApp(a)))
    await h?.close()
  })

  it('A adds a private and a public drill; anyone (friend or not) reads and saves the public one only', async () => {
    const [a, b, c] = await Promise.all([dancer('Ada'), dancer('Bo'), dancer('Cy')])
    await b.client.addFriend({ handle: a.handle, via: 'qr' })

    const video = await a.client.saveItem({
      type: 'drill', title: 'Anchor study', text: 'Triple, triple, settle.', durationSec: 90,
      tags: ['anchor', 'musicality'], inStudio: false, visibility: 'private',
    })
    const { id, ...doc } = video
    expect(ItemDoc.parse(doc).owner).toEqual({ kind: 'user', id: a.uid })
    const pub = await a.client.saveItem({ type: 'drill', title: 'Anchor triple', durationSec: 60, tags: [], inStudio: true, visibility: 'public' })

    // B, a friend: no longer sees the private one; saves the public one.
    expect(await b.client.item(id)).toBeNull()
    expect((await b.client.items({ kind: 'user', id: a.uid })).map((i) => i.id)).toEqual([pub.id])
    await b.client.saveToLibrary('item', pub.id)
    expect((await b.client.library()).map((l) => l.item?.title)).toEqual(['Anchor triple'])

    // C, not a friend: the same: only the public item; the private one can't be read or saved.
    expect(await c.client.item(id)).toBeNull()
    expect((await c.client.items({ kind: 'user', id: a.uid })).map((i) => i.id)).toEqual([pub.id])
    await expect(c.client.saveToLibrary('item', id)).rejects.toMatchObject({ code: 'not_found' })
    await c.client.saveToLibrary('item', pub.id)
    expect((await c.client.library()).map((l) => l.id)).toEqual([pub.id])

    // A makes it public, and now B can read it.
    const edited = await a.client.saveItem({ ...(({ id: _i, owner: _o, createdAt: _c, ...r }) => r)(video), inStudio: true, visibility: 'public' }, id)
    expect(edited.createdAt).toBe(video.createdAt)
    expect((await b.client.item(id))?.title).toBe('Anchor study')
    await b.client.saveToLibrary('item', id)
    await expect(b.client.saveItem({ type: 'drill', title: 'Mine now', durationSec: 60, tags: [], inStudio: true, visibility: 'public' }, id))
      .rejects.toMatchObject({ code: 'forbidden' })
    const me = await a.client.saveMe({ studio: { room: 'rooftop' }, catchphrase: 'Triples all day' })
    expect((await b.client.user(a.uid))?.studio.room).toBe(me.studio.room)

    // Collections: B sees A's public one only.
    const draft = await a.client.saveCircuit({ name: 'Draft', steps: [{ itemId: id, seconds: 60 }], published: false, visibility: 'private' })
    const pubC = await a.client.saveCircuit({ name: 'Warm-up', steps: [{ itemId: id, seconds: 60 }, { itemId: pub.id, seconds: 30 }], published: true, visibility: 'public' })
    expect((await b.client.circuits({ kind: 'user', id: a.uid })).map((x) => x.id)).toEqual([pubC.id])
    expect(await b.client.circuit(draft.id)).toBeNull()
    await b.client.saveToLibrary('circuit', pubC.id)

    // A removes the item: B's entry stays but no longer resolves; A's own entry goes.
    await a.client.saveToLibrary('item', id)
    await a.client.deleteItem(id)
    expect(await a.client.item(id)).toBeNull()
    expect((await a.client.library()).some((l) => l.id === id)).toBe(false)
    expect((await b.client.library()).find((l) => l.id === id)?.item).toBeUndefined()
    await b.client.removeFromLibrary(id)
  })
})
