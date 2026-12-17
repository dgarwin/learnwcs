// WS-TIDY: POST /me/starter against the emulators (a new player's starter
// drills and circuits, once), and the web Firestore DataClient's addStarter,
// addToSmartDrills and dueDrills over the real rules.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { AddFriendRes, LocalRes, SEED, STARTER, StarterRes, TOM_ITEM, TOM_UID, friendshipId, sm2, levelCircuits, starterCircuits, starterItems } from '@8bit/shared'
import type { DataClient } from '../../../apps/web/src/data/client.ts'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { call, dancer, expectError, harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('WS-TIDY starter content and smart drills (emulator)', () => {
  let h: Harness
  const apps: FirebaseApp[] = []

  const starter = async (token: string, body: Record<string, unknown> = {}) => {
    const res = await call(h, 'POST', '/me/starter', { token, body })
    expect(res.status).toBe(200)
    return StarterRes.parse(await res.json())
  }
  const ids = async (uid: string, sub: string) => (await h.db.collection(`users/${uid}/${sub}`).get()).docs.map((d) => d.id).sort()

  async function webDancer(name: string): Promise<{ uid: string; client: DataClient }> {
    const u = await signUp()
    const app = initializeApp({ projectId, apiKey: 'fake-api-key' }, `tidy-${rand()}`)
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
    const handle = uniqueHandle('td')
    await client.claimHandle(handle)
    await client.saveMe({ handle, displayName: name })
    return { uid: u.uid, client }
  }

  beforeAll(async () => {
    h = harness()
    // The coaches and the starter content, as the seed has them (ids are fixed, so this is idempotent).
    const batch = h.db.batch()
    for (const id of ['u_rio', 'u_wren'] as const) batch.set(h.db.doc(`users/${id}`), SEED.users[id])
    for (const [id, d] of Object.entries(starterItems())) batch.set(h.db.doc(`items/${id}`), d)
    for (const [id, d] of Object.entries(starterCircuits())) batch.set(h.db.doc(`circuits/${id}`), d)
    await batch.commit()
  })
  afterAll(async () => {
    await Promise.all(apps.map((a) => deleteApp(a)))
    await h?.close()
  })

  it('adds every starter drill and circuit to a new library, with the drills due now in smart drills', async () => {
    const d = await dancer(h)
    expect(await starter(d.idToken)).toEqual({ added: true, items: STARTER.items.length, circuits: STARTER.circuits.length })
    expect(await ids(d.uid, 'library')).toEqual([...STARTER.items, ...STARTER.circuits].sort())
    expect(await ids(d.uid, 'drills')).toEqual([...STARTER.items].sort())
    const lib = (await h.db.doc(`users/${d.uid}/library/ci_starter_p1`).get()).data()
    expect(lib).toEqual({ kind: 'circuit', id: 'ci_starter_p1', tags: [], savedAt: SEED.now })
    const drill = (await h.db.doc(`users/${d.uid}/drills/${STARTER.items[0]}`).get()).data()
    expect(drill).toEqual(sm2.newDrillState(new Date(SEED.now)))
  })

  it('is idempotent: a second call adds nothing, resets nothing and brings nothing back', async () => {
    const d = await dancer(h)
    // Saved before sign-up finished: kept as it is.
    await h.db.doc(`users/${d.uid}/library/it_starter_p3_move`).set({ kind: 'item', id: 'it_starter_p3_move', tags: ['mine'], savedAt: '2026-12-01T00:00:00.000Z' })
    expect((await starter(d.idToken)).added).toBe(true)
    expect((await h.db.doc(`users/${d.uid}/library/it_starter_p3_move`).get()).get('tags')).toEqual(['mine'])
    // Practised one, removed another.
    const practised = sm2.rate(sm2.newDrillState(new Date(SEED.now)), 'easy', new Date(SEED.now))
    await h.db.doc(`users/${d.uid}/drills/it_starter_p1_move`).set(practised)
    await h.db.doc(`users/${d.uid}/library/it_starter_p4_dance`).delete()
    const before = await ids(d.uid, 'library')
    // Twice more, at once: still nothing new.
    const again = await Promise.all([starter(d.idToken), starter(d.idToken)])
    expect(again).toEqual([{ added: false, items: 0, circuits: 0 }, { added: false, items: 0, circuits: 0 }])
    expect(await ids(d.uid, 'library')).toEqual(before)
    expect((await h.db.doc(`users/${d.uid}/drills/it_starter_p1_move`).get()).data()).toEqual(practised)
  })

  it('writes the starter content first where the project lacks it (a fresh production)', async () => {
    await h.db.doc('items/it_starter_p5_partner').delete()
    await h.db.doc('circuits/ci_starter_p5').delete()
    const d = await dancer(h)
    expect(await starter(d.idToken)).toEqual({ added: true, items: STARTER.items.length, circuits: STARTER.circuits.length })
    expect((await h.db.doc('items/it_starter_p5_partner').get()).data()).toEqual(starterItems().it_starter_p5_partner)
    expect((await h.db.doc('circuits/ci_starter_p5').get()).data()).toEqual(starterCircuits().ci_starter_p5)
    expect((await h.db.doc('users/u_wren').get()).exists).toBe(true)
  })

  it('a competitor starts with their WSDC level’s circuit (placeholder), written where missing', async () => {
    const d = await dancer(h)
    expect(await starter(d.idToken, { level: 'advanced' })).toEqual({ added: true, items: STARTER.items.length, circuits: 1 })
    expect(await ids(d.uid, 'library')).toEqual([...STARTER.items, 'ci_starter_advanced'].sort())
    expect((await h.db.doc('circuits/ci_starter_advanced').get()).data()).toEqual(levelCircuits().ci_starter_advanced)
    const e = await dancer(h)
    await expectError(await call(h, 'POST', '/me/starter', { token: e.idToken, body: { level: 'pro' } }), 400, 'bad_request')
  })

  it('needs a profile and a token, and takes no other fields', async () => {
    const u = await signUp()
    await expectError(await call(h, 'POST', '/me/starter', { token: u.idToken, body: {} }), 400, 'bad_request')
    expect(await ids(u.uid, 'library')).toEqual([])
    await expectError(await call(h, 'POST', '/me/starter', { body: {} }), 401, 'unauthenticated')
    const d = await dancer(h)
    await expectError(await call(h, 'POST', '/me/starter', { token: d.idToken, body: { items: ['it_rio_anchor'] } }), 400, 'bad_request')
    expect(await ids(d.uid, 'library')).toEqual([])
  })

  it('through the web client: the starter circuits resolve under the rules, and anything can join smart drills', async () => {
    const a = await webDancer('Ada')
    expect((await a.client.addStarter()).added).toBe(true)
    expect((await a.client.addStarter()).added).toBe(false)
    const lib = await a.client.library()
    // Ada is no coach's friend, yet every starter circuit and drill resolves.
    expect(lib.filter((l) => l.kind === 'circuit').map((l) => l.circuit?.id).sort()).toEqual([...STARTER.circuits].sort())
    expect(lib.filter((l) => l.kind === 'item').every((l) => l.item?.type === 'drill')).toBe(true)
    expect((await a.client.dueDrills(Number.MAX_SAFE_INTEGER)).map((d) => d.item.id).sort()).toEqual([...STARTER.items].sort())
    // Tag edits on a starter circuit save again under the rules.
    await a.client.saveToLibrary('circuit', 'ci_starter_p1', ['warmup'])

    // A note of her own becomes a smart drill; it's saved to her library on the way.
    const note = await a.client.saveItem({ type: 'note', title: 'Frame check', text: 'Elbows soft.', tags: [], inStudio: true, visibility: 'friends' })
    expect(await a.client.addToSmartDrills(note.id)).toEqual(sm2.newDrillState(new Date(SEED.now)))
    const queue = await a.client.dueDrills(Number.MAX_SAFE_INTEGER)
    expect(queue.find((d) => d.item.id === note.id)?.state).toEqual(sm2.newDrillState(new Date(SEED.now)))
    expect((await a.client.library()).some((l) => l.id === note.id)).toBe(true)
    // Rated, then added again: its schedule is kept.
    const rated = await a.client.rateDrill(note.id, 'easy')
    expect(await a.client.addToSmartDrills(note.id)).toEqual(rated)
    await expect(a.client.addToSmartDrills('it_nope')).rejects.toMatchObject({ code: 'not_found' })
  })

  it('POST /me/first-friend: Tom is written once, with his MySpace link, and is everyone\'s friend, once', async () => {
    const a = await dancer(h)
    const b = await dancer(h)
    const first = async (token: string) => {
      const res = await call(h, 'POST', '/me/first-friend', { token, body: {} })
      expect(res.status).toBe(200)
      return AddFriendRes.parse(await res.json())
    }
    const r1 = await first(a.idToken)
    expect(r1).toMatchObject({ created: true, friend: { uid: TOM_UID, displayName: 'Tom', catchphrase: 'Thanks for the add!' } })
    expect((await first(a.idToken)).created).toBe(false)
    expect((await first(b.idToken)).created).toBe(true)
    expect((await h.db.doc(`friendships/${friendshipId(a.uid, TOM_UID)}`).get()).exists).toBe(true)
    expect((await h.db.doc(`items/${TOM_ITEM}`).get()).data()).toMatchObject({ url: 'https://myspace.com/', inStudio: true, owner: { kind: 'user', id: TOM_UID } })
    expect((await h.db.doc('handles/tom').get()).get('uid')).toBe(TOM_UID)
    await expectError(await call(h, 'POST', '/me/first-friend', { token: a.idToken, body: { extra: 1 } }), 400, 'bad_request')

    // The web client: Tom shows up among your friends.
    const w = await webDancer('Tess')
    expect((await w.client.addFirstFriend()).created).toBe(true)
    expect((await w.client.friends()).map((f) => f.id)).toContain(TOM_UID)
  })

  it('POST /me/local: the nearest dance within reach joins your places and sets your home scene; the position is not kept', async () => {
    const id = `ev_local_${rand()}`
    const ev = { ...SEED.events.ev_bop, name: 'Far North Social', scene: 'anchorage', code: `L${rand(6).toUpperCase()}`, geo: { lat: 61.2181, lng: -149.9003, geohash: 'bcs1' } }
    await h.db.doc(`events/${id}`).set(ev)
    const d = await dancer(h)
    const local = async (body: unknown) => call(h, 'POST', '/me/local', { token: d.idToken, body })

    const none = LocalRes.parse(await (await local({ lat: -60, lng: 0 })).json())
    expect(none).toMatchObject({ found: null, scene: null })
    expect(none.nearest!.km).toBeGreaterThan(100)
    const res = await local({ lat: 61.2, lng: -149.9 })
    expect(res.status).toBe(200)
    const near = LocalRes.parse(await res.json())
    expect(near).toMatchObject({ scene: 'anchorage', found: { eventId: id, created: true } })
    expect((await h.db.doc(`users/${d.uid}`).get()).get('homeScene')).toBe('anchorage')
    expect((await h.db.doc(`users/${d.uid}/places/${id}`).get()).data()).toMatchObject({ via: 'nearby' })
    expect(LocalRes.parse(await (await local({ lat: 61.2, lng: -149.9 })).json()).found!.created).toBe(false)
    // Nothing with the coordinates was written under the dancer.
    const docs = [await h.db.doc(`users/${d.uid}`).get(), ...(await h.db.collection(`users/${d.uid}/places`).get()).docs]
    expect(JSON.stringify(docs.map((x) => x.data()))).not.toMatch(/61\.2|149\.9/)
    await expectError(await local({ lat: 91, lng: 0 }), 400, 'bad_request')
  })
})
