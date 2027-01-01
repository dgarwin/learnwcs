// The web app's Firestore DataClient (apps/web/src/data/firestore.ts) against
// the emulators, with its api calls routed into this api app in-process.
// Lives here because this suite already has the emulator users and the api.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { AddFriendRes, ItemDoc, PublicProfile, SEED, UserDoc } from '@8bit/shared'
import type { DataClient } from '../../../apps/web/src/data/client.ts'
import { DataError } from '../../../apps/web/src/data/client.ts'
import { createFirestoreClient } from '../../../apps/web/src/data/firestore.ts'
import { harness, hasEmulator, projectId, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('web Firestore DataClient (emulator)', () => {
  let h: Harness
  const apps: FirebaseApp[] = []

  async function signedIn(): Promise<{ uid: string; client: DataClient }> {
    const u = await signUp()
    const app = initializeApp({ projectId, apiKey: 'fake-api-key' }, `web-${rand()}`)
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
    return { uid: u.uid, client }
  }

  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await Promise.all(apps.map((a) => deleteApp(a)))
    await h?.close()
  })

  it('onboards, befriends, and reads a friend\'s world through the rules', async () => {
    const a = await signedIn()
    const b = await signedIn()
    expect(await a.client.me()).toBeNull()
    await expect(a.client.saveMe({ displayName: 'A' })).rejects.toMatchObject({ code: 'bad_request' })

    const [ha, hb] = [uniqueHandle('wa'), uniqueHandle('wb')]
    await a.client.claimHandle(ha)
    await b.client.claimHandle(hb)
    await expect(b.client.claimHandle(ha)).rejects.toMatchObject({ code: 'conflict' })
    const meA = await a.client.saveMe({ handle: ha, displayName: 'Ada', catchphrase: 'Anchor!' })
    const { id: _a, ...userDoc } = meA
    expect(UserDoc.parse(userDoc).handle).toBe(ha)
    await b.client.saveMe({ handle: hb, displayName: 'Bo' })
    expect((await a.client.saveMe({ catchphrase: 'Stretch' })).catchphrase).toBe('Stretch')

    const note = await a.client.saveItem({ type: 'drill', title: 'Only me', text: 'hi', durationSec: 60, tags: [], inStudio: false, visibility: 'private' })
    const { id: _n, ...itemDoc } = note
    expect(ItemDoc.parse(itemDoc).owner).toEqual({ kind: 'user', id: a.uid })
    const pub = await a.client.saveItem({ type: 'drill', title: 'Public drill', durationSec: 60, tags: [], inStudio: true, visibility: 'public' })

    expect(PublicProfile.parse(await b.client.profile(ha))).toMatchObject({ handle: ha, counts: { drill: 1 } })
    expect(await b.client.profile(uniqueHandle('none'))).toBeNull()

    // Not friends yet: only the public item, and no profile.
    expect((await b.client.items({ kind: 'user', id: a.uid })).map((i) => i.id)).toEqual([pub.id])
    expect(await b.client.item(note.id)).toBeNull()
    expect(await b.client.user(a.uid)).toBeNull()

    const res = AddFriendRes.parse(await b.client.addFriend({ handle: ha, via: 'qr' }))
    expect(res.created).toBe(true)
    // Friends see what anyone sees: the public one. Private is only you.
    expect((await b.client.items({ kind: 'user', id: a.uid })).map((i) => i.id)).toEqual([pub.id])
    expect(await b.client.item(note.id)).toBeNull()
    // A sees both of her own.
    expect((await a.client.items({ kind: 'user', id: a.uid })).map((i) => i.id).sort()).toEqual([note.id, pub.id].sort())
    expect((await b.client.friends()).map((f) => f.id)).toEqual([a.uid])
    expect((await a.client.friends()).map((f) => f.id)).toEqual([b.uid])
    const world = await b.client.world()
    expect(world.nodes.map((n) => n.kind).sort()).toEqual(['friend', 'me'])
    const feed = await b.client.sinceLastTime()
    expect(feed.map((f) => f.id)).toEqual([pub.id])

    // Library, sessions, circuits, settings: owner writes.
    await b.client.saveToLibrary('item', pub.id, ['anchor'])
    await expect(b.client.saveToLibrary('item', 'it_missing')).rejects.toBeInstanceOf(DataError)
    expect((await b.client.library()).map((l) => l.item?.id)).toEqual([pub.id])
    const logged = await b.client.logSession({ startedAt: SEED.now, seconds: 90, kind: 'item', items: [pub.id], tz: 'UTC' })
    expect(logged).toEqual({ day: '2026-12-14', credit: { seconds: 90, rawSeconds: 90 } })
    const ci = await b.client.saveCircuit({ name: 'Mine', steps: [{ itemId: pub.id, seconds: 60 }, { itemId: pub.id, seconds: 30 }], published: false })
    expect(ci.totalSec).toBe(90)
    expect((await b.client.circuits({ kind: 'user', id: b.uid })).map((c) => c.id)).toEqual([ci.id])
    expect(await a.client.circuits({ kind: 'user', id: b.uid })).toEqual([])
    expect(await a.client.circuit(ci.id)).toBeNull()
    await b.client.removeFromLibrary(pub.id)
    expect(await b.client.library()).toEqual([])

    expect((await b.client.settings()).pushTokens).toEqual([])
    expect((await b.client.saveSettings({ locationConsent: true })).locationConsent).toBe(true)
    await b.client.registerPush('tok')
    expect((await b.client.settings()).pushTokens).toEqual(['tok'])

    expect((await b.client.myStats()).stats.days28).toBe(0)
    expect(await b.client.mySessions()).toEqual([expect.objectContaining({ startedAt: SEED.now, seconds: 90, kind: 'item', items: [pub.id] })])
    expect(await a.client.mySessions()).toEqual([])
    expect((await b.client.leaderboard('friends')).rows).toEqual([])
    expect((await b.client.leaderboard('global')).rows).toEqual(expect.any(Array))

    // Others' items are not ours to change.
    await expect(b.client.deleteItem(note.id)).rejects.toMatchObject({ code: 'forbidden' })
    await a.client.deleteItem(note.id)

    // Social (WS-SOCIAL): nearby is off until turned on.
    expect(await b.client.nearby()).toEqual({ on: false, expiresAt: null, people: [] })

    // Report and block ends the friendship.
    await b.client.report({ targetKind: 'user', id: a.uid, reason: 'test', block: true })
    expect(await b.client.friends()).toEqual([])
    await expect(a.client.addFriend({ handle: hb, via: 'qr' })).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('Discover lists only drills and collections their owners put in it, with the owner’s name', async () => {
    const a = await signedIn()
    const b = await signedIn()
    const [ha, hb] = [uniqueHandle('da'), uniqueHandle('db')]
    await a.client.claimHandle(ha)
    await a.client.saveMe({ handle: ha, displayName: 'Dee' })
    await b.client.claimHandle(hb)
    await b.client.saveMe({ handle: hb, displayName: 'Bea' })
    const tag = rand(8)
    const linkOnly = await a.client.saveItem({ type: 'drill', title: `Link only ${tag}`, tags: [], inStudio: true, visibility: 'public' })
    // Ready for Discover: a special tag, a video and 100+ characters of instructions.
    const ready = { url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' as const, text: 'Walk forward on 1 and 2 along the slot, small steps under your body, knees soft, and let your weight roll through.' }
    const listed = await a.client.saveItem({ type: 'drill', title: `Listed ${tag}`, tags: ['locomotion'], ...ready, inStudio: true, visibility: 'public', discover: true })
    // Discover on but not ready (no special tag): not listed.
    const notReady = await a.client.saveItem({ type: 'drill', title: `Not ready ${tag}`, tags: ['footwork'], ...ready, inStudio: true, visibility: 'public', discover: true })
    expect(listed.ownerName).toBe('Dee')
    const ids = (await b.client.discoverDrills()).map((d) => d.id)
    expect(ids).toContain(listed.id)
    expect(ids).not.toContain(linkOnly.id)
    expect(ids).not.toContain(notReady.id)
    // Still readable by link.
    expect((await b.client.item(linkOnly.id))?.title).toBe(`Link only ${tag}`)

    const c1 = await a.client.saveCircuit({ name: `In ${tag}`, steps: [{ itemId: listed.id, seconds: 60 }], published: true, visibility: 'public', discover: true })
    const c2 = await a.client.saveCircuit({ name: `Out ${tag}`, steps: [{ itemId: listed.id, seconds: 60 }], published: true, visibility: 'public' })
    const cs = (await b.client.discoverCollections()).map((c) => c.id)
    expect(cs).toContain(c1.id)
    expect(cs).not.toContain(c2.id)
  })

  it('adds a place from an event code', async () => {
    const a = await signedIn()
    const code = `W${rand(6).toUpperCase()}`
    const eventId = `ev_${rand()}`
    await h.db.doc(`events/${eventId}`).set({ ...SEED.events.ev_bop, code })
    expect((await a.client.addPlace(code)).created).toBe(true)
    expect((await a.client.event(eventId))?.name).toBe('Bop Night')
    await expect(a.client.addPlace('ZZZZ9999')).rejects.toMatchObject({ code: 'not_found' })
  })
})
