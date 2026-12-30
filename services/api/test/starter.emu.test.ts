// WS-TIDY: POST /me/starter against the emulators (a new player's starter
// drills and circuits, once), and the web Firestore DataClient's addStarter
// over the real rules.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { AddFriendRes, LocalRes, SEED, STARTER, StarterRes, TOM_ITEM, TOM_UID, friendshipId, tomItem, levelCircuits, roleCircuits, skillItems, STARTER_DRILLS, starterCircuits, starterItems, starterPick, TUTORIAL_CIRCUIT, TUTORIAL_ITEM, tutorialCircuit, tutorialItems } from '@8bit/shared'
import type { DataClient } from '../../../apps/web/src/data/client.ts'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { call, dancer, expectError, harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('WS-TIDY starter content (emulator)', () => {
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

  it('adds every starter drill and collection to a new library', async () => {
    const d = await dancer(h)
    expect(await starter(d.idToken)).toEqual({ added: true, items: starterPick(STARTER.circuits).items.length, circuits: STARTER.circuits.length + 1 })
    expect(await ids(d.uid, 'library')).toEqual([...starterPick(STARTER.circuits).items, ...STARTER.circuits, TUTORIAL_CIRCUIT].sort())
    // Smart drills are gone: no drill states are written any more.
    expect(await ids(d.uid, 'drills')).toEqual([])
    const lib = (await h.db.doc(`users/${d.uid}/library/ci_starter_p1`).get()).data()
    expect(lib).toEqual({ kind: 'circuit', id: 'ci_starter_p1', tags: [], savedAt: SEED.now })
  })

  it('is idempotent: a second call adds nothing, resets nothing and brings nothing back', async () => {
    const d = await dancer(h)
    // Saved before sign-up finished: kept as it is.
    await h.db.doc(`users/${d.uid}/library/it_starter_p3_move`).set({ kind: 'item', id: 'it_starter_p3_move', tags: ['mine'], savedAt: '2026-12-01T00:00:00.000Z' })
    expect((await starter(d.idToken)).added).toBe(true)
    expect((await h.db.doc(`users/${d.uid}/library/it_starter_p3_move`).get()).get('tags')).toEqual(['mine'])
    // Removed one.
    await h.db.doc(`users/${d.uid}/library/it_starter_p4_dance`).delete()
    const before = await ids(d.uid, 'library')
    // Twice more, at once: still nothing new.
    const again = await Promise.all([starter(d.idToken), starter(d.idToken)])
    expect(again).toEqual([{ added: false, items: 0, circuits: 0 }, { added: false, items: 0, circuits: 0 }])
    expect(await ids(d.uid, 'library')).toEqual(before)
  })

  it('writes the starter content first where the project lacks it (a fresh production)', async () => {
    await h.db.doc('items/it_starter_p5_partner').delete()
    await h.db.doc('circuits/ci_starter_p5').delete()
    const d = await dancer(h)
    expect(await starter(d.idToken)).toEqual({ added: true, items: starterPick(STARTER.circuits).items.length, circuits: STARTER.circuits.length + 1 })
    expect((await h.db.doc('items/it_starter_p5_partner').get()).data()).toEqual(starterItems().it_starter_p5_partner)
    expect((await h.db.doc('circuits/ci_starter_p5').get()).data()).toEqual(starterCircuits().ci_starter_p5)
    expect((await h.db.doc('users/u_wren').get()).exists).toBe(true)
  })

  it('adds just the picked collections and their drills, written from the code (an edited copy is put back)', async () => {
    await h.db.doc('circuits/ci_starter_p4_lead').set({ ...roleCircuits().ci_starter_p4_lead, name: 'Old name' })
    const d = await dancer(h)
    const pick = ['ci_starter_p4_lead']
    expect(await starter(d.idToken, { collections: pick })).toEqual({ added: true, items: 7, circuits: 2 })
    expect(await ids(d.uid, 'library')).toEqual([...starterPick(pick).items, ...starterPick(pick).circuits].sort())
    expect((await h.db.doc('circuits/ci_starter_p4_lead').get()).data()).toEqual(roleCircuits().ci_starter_p4_lead)
    // None picked: just the tutorial.
    const e = await dancer(h)
    expect(await starter(e.idToken, { collections: [] })).toEqual({ added: true, items: 3, circuits: 1 })
    expect(await ids(e.uid, 'library')).toEqual([...starterPick([]).items, TUTORIAL_CIRCUIT].sort())
    expect((await h.db.doc(`items/${TUTORIAL_ITEM}`).get()).data()).toEqual(tutorialItems()[TUTORIAL_ITEM])
    expect((await h.db.doc(`circuits/${TUTORIAL_CIRCUIT}`).get()).data()).toEqual(tutorialCircuit())
    // Only starter collections.
    const f = await dancer(h)
    await expectError(await call(h, 'POST', '/me/starter', { token: f.idToken, body: { collections: ['ci_maya_bops'] } }), 400, 'bad_request')
  })

  it('adds the tutorial and just the starter drills picked, written from the code', async () => {
    await h.db.doc('items/it_skill_frame_stretch').set({ ...skillItems().it_skill_frame_stretch, title: 'Old title' })
    const d = await dancer(h)
    const pick = ['it_skill_frame_stretch', 'it_skill_music_patterns']
    expect(await starter(d.idToken, { drills: pick })).toEqual({ added: true, items: 5, circuits: 1 })
    expect(await ids(d.uid, 'library')).toEqual([...starterPick([], pick).items, TUTORIAL_CIRCUIT].sort())
    for (const id of pick) expect((await h.db.doc(`items/${id}`).get()).data()).toEqual(skillItems()[id])
    // Only starter drills.
    const f = await dancer(h)
    await expectError(await call(h, 'POST', '/me/starter', { token: f.idToken, body: { drills: ['it_maya_bop'] } }), 400, 'bad_request')
    expect(STARTER_DRILLS).toHaveLength(10)
  })

  it('a competitor starts with their WSDC level’s collection (placeholder), written where missing', async () => {
    const d = await dancer(h)
    const adv = starterPick(['ci_starter_advanced'])
    expect(await starter(d.idToken, { level: 'advanced' })).toEqual({ added: true, items: adv.items.length, circuits: 2 })
    expect(await ids(d.uid, 'library')).toEqual([...adv.items, ...adv.circuits].sort())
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

  it('through the web client: the starter collections resolve under the rules', async () => {
    const a = await webDancer('Ada')
    expect((await a.client.addStarter()).added).toBe(true)
    expect((await a.client.addStarter()).added).toBe(false)
    const lib = await a.client.library()
    // Ada is no coach's friend, yet every starter circuit and drill resolves.
    expect(lib.filter((l) => l.kind === 'circuit').map((l) => l.circuit?.id).sort()).toEqual([...STARTER.circuits, TUTORIAL_CIRCUIT].sort())
    expect(lib.filter((l) => l.kind === 'item').every((l) => l.item?.type === 'drill')).toBe(true)
    // Tag edits on a starter circuit save again under the rules.
    await a.client.saveToLibrary('circuit', 'ci_starter_p1', ['warmup'])
  })

  it('POST /me/first-friend: Tom is written once, with his drill on the mat, and is everyone\'s friend, once', async () => {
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
    expect((await h.db.doc(`items/${TOM_ITEM}`).get()).data()).toMatchObject({ type: 'drill', title: 'Come visit me on Myspace!', url: 'https://myspace.com/tom', inStudio: true, owner: { kind: 'user', id: TOM_UID } })
    expect((await h.db.doc('handles/tom').get()).get('uid')).toBe(TOM_UID)
    // An older Tom drill is brought up to date.
    const { url: _u, provider: _p, ...old } = tomItem()
    await h.db.doc(`items/${TOM_ITEM}`).set({ ...old, title: 'Ask someone new to dance' })
    await first(b.idToken)
    expect((await h.db.doc(`items/${TOM_ITEM}`).get()).get('title')).toBe('Come visit me on Myspace!')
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
