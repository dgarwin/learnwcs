// Endpoint tests against the Auth and Firestore emulators (Gate 1 "API").
// Every test makes its own users and handles, so files can run in parallel
// on one emulator without clearing it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  AddFriendRes, AddPlaceRes, ClaimHandleRes, OkRes, PublicProfile, ReportDoc, SEED, SettingsDoc, friendshipId,
} from '@8bit/shared'
import { createApp } from '../src/app.ts'
import { call, dancer, expectError, harness, hasEmulator, rand, signUp, uniqueHandle, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('api endpoints (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  describe('GET /u/:handle', () => {
    it('returns only public fields: no email, no settings', async () => {
      const a = await dancer(h)
      await h.db.doc(`users/${a.uid}/private/settings`).set({ ...SEED.settings.u_me, email: a.email, pushTokens: ['secret-token'] })
      await h.db.collection('items').add({
        owner: { kind: 'user', id: a.uid }, type: 'drill', title: 'd', durationSec: 60, tags: [], inStudio: true, visibility: 'friends', createdAt: SEED.now,
      })
      await h.db.collection('items').add({
        owner: { kind: 'user', id: a.uid }, type: 'drill', title: 'off', durationSec: 60, tags: [], inStudio: false, visibility: 'friends', createdAt: SEED.now,
      })
      // A video from before videos were removed doesn't count.
      await h.db.collection('items').add({
        owner: { kind: 'user', id: a.uid }, type: 'video', title: 'v', tags: [], inStudio: true, visibility: 'friends', createdAt: SEED.now,
      })
      const res = await call(h, 'GET', `/u/${a.handle}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('cache-control')).toContain('public')
      const text = await res.text()
      const body = PublicProfile.parse(JSON.parse(text))
      expect(Object.keys(body).sort()).toEqual(
        ['catchphrase', 'counts', 'displayName', 'handle', 'homeScene', 'role', 'sprite', 'studio', 'uid'],
      )
      expect(body).toMatchObject({ uid: a.uid, handle: a.handle, counts: { drill: 1 } })
      expect(text).not.toContain(a.email)
      expect(text).not.toContain('secret-token')
      for (const k of ['email', 'settings', 'pushTokens', 'reminders', 'locationConsent', 'createdAt']) expect(text).not.toContain(k)
    })
    it('matches handles in any case, and answers under /api', async () => {
      const a = await dancer(h)
      expect((await call(h, 'GET', `/u/${a.handle.toUpperCase()}`)).status).toBe(200)
      expect((await call(h, 'GET', `/api/u/${a.handle}`)).status).toBe(200)
    })
    it('is 404 for an unknown handle, or a handle with no profile yet', async () => {
      await expectError(await call(h, 'GET', `/u/${uniqueHandle('nobody')}`), 404, 'not_found')
      const u = await signUp()
      const handle = uniqueHandle('np')
      await h.db.doc(`handles/${handle}`).set({ uid: u.uid })
      await expectError(await call(h, 'GET', `/u/${handle}`), 404, 'not_found')
    })
    it('works with the default firebase-admin app when no deps are injected', async () => {
      const app = createApp({ log: () => {} })
      await expectError(await app.request(`/u/${uniqueHandle('nobody')}`), 404, 'not_found')
    })
  })

  describe('POST /handles/claim', () => {
    it('claims a free handle, and re-claiming your own is fine', async () => {
      const u = await signUp()
      const handle = uniqueHandle('c')
      const res = await call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle } })
      expect(res.status).toBe(200)
      expect(ClaimHandleRes.parse(await res.json())).toEqual({ handle })
      expect((await h.db.doc(`handles/${handle}`).get()).data()).toEqual({ uid: u.uid })
      expect((await call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle } })).status).toBe(200)
    })
    it('is 409 conflict when someone else has it', async () => {
      const [a, b] = await Promise.all([signUp(), signUp()])
      const handle = uniqueHandle('c')
      expect((await call(h, 'POST', '/handles/claim', { token: a.idToken, body: { handle } })).status).toBe(200)
      await expectError(await call(h, 'POST', '/handles/claim', { token: b.idToken, body: { handle } }), 409, 'conflict')
      expect((await h.db.doc(`handles/${handle}`).get()).get('uid')).toBe(a.uid)
    })
    it('changing handles releases the old one and updates the profile', async () => {
      const a = await dancer(h)
      const next = uniqueHandle('n')
      expect((await call(h, 'POST', '/handles/claim', { token: a.idToken, body: { handle: next } })).status).toBe(200)
      expect((await h.db.doc(`handles/${a.handle}`).get()).exists).toBe(false)
      expect((await h.db.doc(`users/${a.uid}`).get()).get('handle')).toBe(next)
      // The old one is free for anyone now.
      const b = await signUp()
      expect((await call(h, 'POST', '/handles/claim', { token: b.idToken, body: { handle: a.handle } })).status).toBe(200)
    })
    it('releases a handle claimed before the profile was saved', async () => {
      const u = await signUp()
      const [first, second] = [uniqueHandle('f'), uniqueHandle('s')]
      await call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle: first } })
      await call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle: second } })
      expect((await h.db.doc(`handles/${first}`).get()).exists).toBe(false)
      expect((await h.db.collection('handles').where('uid', '==', u.uid).get()).docs.map((d) => d.id)).toEqual([second])
    })
    it('rejects a malformed handle with 400', async () => {
      const u = await signUp()
      const bad = await expectError(await call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle: 'No Spaces!' } }), 400, 'bad_request')
      expect(bad.error.details).toEqual([expect.objectContaining({ path: 'handle' })])
    })
    it('20 concurrent claims of the same handle produce exactly one success', async () => {
      const users = await Promise.all(Array.from({ length: 20 }, () => signUp()))
      const handle = uniqueHandle('race')
      const results = await Promise.all(
        users.map((u) => call(h, 'POST', '/handles/claim', { token: u.idToken, body: { handle } })),
      )
      const statuses = results.map((r) => r.status)
      expect(statuses.filter((s) => s === 200)).toHaveLength(1)
      expect(statuses.filter((s) => s === 409)).toHaveLength(19)
      for (const r of results) if (r.status === 409) await expectError(r, 409, 'conflict')
      const winner = users[statuses.indexOf(200)]
      expect((await h.db.doc(`handles/${handle}`).get()).get('uid')).toBe(winner.uid)
      expect((await h.db.collection('handles').where('uid', 'in', users.map((u) => u.uid)).get()).size).toBe(1)
    })
  })

  describe('POST /friends', () => {
    it('makes one friendship, idempotently, with AddFriendRes', async () => {
      const [a, b] = await Promise.all([dancer(h), dancer(h)])
      const first = await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'qr' } })
      expect(first.status).toBe(200)
      const res = AddFriendRes.parse(await first.json())
      expect(res).toMatchObject({ friendshipId: friendshipId(a.uid, b.uid), created: true, friend: { uid: a.uid, handle: a.handle } })
      const doc = (await h.db.doc(`friendships/${res.friendshipId}`).get()).data()
      expect(doc).toEqual({ a: [a.uid, b.uid].sort()[0], b: [a.uid, b.uid].sort()[1], via: 'qr', createdAt: SEED.now })

      const again = await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'link' } })
      expect(AddFriendRes.parse(await again.json()).created).toBe(false)
      const back = await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } })
      expect(AddFriendRes.parse(await back.json())).toMatchObject({ created: false, friendshipId: res.friendshipId })
      const all = await h.db.collection('friendships').where('a', 'in', [a.uid, b.uid]).get()
      expect(all.docs.filter((d) => d.id === res.friendshipId)).toHaveLength(1)
      expect(all.size).toBe(1)
      expect((await h.db.doc(`friendships/${res.friendshipId}`).get()).get('via')).toBe('qr')
    })
    it('takes a dance-card code in any case', async () => {
      const [a, b] = await Promise.all([dancer(h), dancer(h)])
      const res = await call(h, 'POST', '/friends', { token: b.idToken, body: { code: a.handle.toUpperCase(), via: 'qr' } })
      expect(AddFriendRes.parse(await res.json())).toMatchObject({ created: true, friend: { uid: a.uid } })
    })
    it('concurrent adds of the same pair still make one document', async () => {
      const [a, b] = await Promise.all([dancer(h), dancer(h)])
      const results = await Promise.all(
        Array.from({ length: 5 }, () => call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'qr' } })),
      )
      const bodies = await Promise.all(results.map(async (r) => AddFriendRes.parse(await r.json())))
      expect(bodies.filter((x) => x.created)).toHaveLength(1)
    })
    it('is 400 for yourself, 404 for an unknown handle, 401 without or with a bad token', async () => {
      const a = await dancer(h)
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: a.handle, via: 'qr' } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: uniqueHandle('ghost'), via: 'qr' } }), 404, 'not_found')
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { code: 'not a handle!', via: 'qr' } }), 404, 'not_found')
      await expectError(await call(h, 'POST', '/friends', { body: { handle: a.handle, via: 'qr' } }), 401, 'unauthenticated')
      await expectError(await call(h, 'POST', '/friends', { token: 'not-a-token', body: { handle: a.handle, via: 'qr' } }), 401, 'unauthenticated')
      await expectError(await call(h, 'POST', '/friends', { token: `${a.idToken}x`, body: { handle: a.handle, via: 'qr' } }), 401, 'unauthenticated')
    })
    it('is 400 for a body with both or neither of handle and code', async () => {
      const a = await dancer(h)
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { via: 'qr' } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: 'abc', code: 'abcd', via: 'qr' } }), 400, 'bad_request')
    })
    it('is 404 for a handle whose owner has no profile yet', async () => {
      const a = await dancer(h)
      const u = await signUp()
      const handle = uniqueHandle('np')
      await h.db.doc(`handles/${handle}`).set({ uid: u.uid })
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle, via: 'qr' } }), 404, 'not_found')
    })
    it('is 403 for a blocked pair, in either direction', async () => {
      const [a, b] = await Promise.all([dancer(h), dancer(h)])
      await h.db.doc(`users/${a.uid}/blocks/${b.uid}`).set({ createdAt: SEED.now })
      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } }), 403, 'forbidden')
      await expectError(await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'qr' } }), 403, 'forbidden')
      expect((await h.db.doc(`friendships/${friendshipId(a.uid, b.uid)}`).get()).exists).toBe(false)
    })
  })

  describe('POST /places', () => {
    it('adds an event by its code, idempotently', async () => {
      const a = await dancer(h)
      const code = `T${rand(6).toUpperCase()}`
      const eventId = `ev_${rand()}`
      await h.db.doc(`events/${eventId}`).set({ ...SEED.events.ev_bop, code })
      const first = await call(h, 'POST', '/places', { token: a.idToken, body: { eventCode: code } })
      expect(AddPlaceRes.parse(await first.json())).toEqual({ eventId, event: { ...SEED.events.ev_bop, code }, created: true })
      expect((await h.db.doc(`users/${a.uid}/places/${eventId}`).get()).data()).toEqual({ addedAt: SEED.now, via: 'qr' })
      const again = await call(h, 'POST', '/places', { token: a.idToken, body: { eventCode: code } })
      expect(AddPlaceRes.parse(await again.json()).created).toBe(false)
    })
    it('is 404 for an unknown code and 400 for a malformed one', async () => {
      const a = await dancer(h)
      await expectError(await call(h, 'POST', '/places', { token: a.idToken, body: { eventCode: 'NOPE0000' } }), 404, 'not_found')
      await expectError(await call(h, 'POST', '/places', { token: a.idToken, body: { eventCode: 'lower' } }), 400, 'bad_request')
    })
  })

  describe('POST /reports', () => {
    it('writes a report', async () => {
      const a = await dancer(h)
      const reason = `spam ${rand()}`
      const res = await call(h, 'POST', '/reports', { token: a.idToken, body: { targetKind: 'item', id: 'it_maya_stretch', reason } })
      expect(OkRes.parse(await res.json())).toEqual({ ok: true })
      const docs = await h.db.collection('reports').where('from', '==', a.uid).get()
      expect(docs.size).toBe(1)
      expect(ReportDoc.parse(docs.docs[0].data())).toEqual({ from: a.uid, targetKind: 'item', targetId: 'it_maya_stretch', reason, createdAt: SEED.now })
      expect((await h.db.collection(`users/${a.uid}/blocks`).get()).size).toBe(0)
    })
    it('with block, blocks the user and ends the friendship', async () => {
      const [a, b] = await Promise.all([dancer(h), dancer(h)])
      await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } })
      const fid = friendshipId(a.uid, b.uid)
      expect((await h.db.doc(`friendships/${fid}`).get()).exists).toBe(true)
      const res = await call(h, 'POST', '/reports', { token: a.idToken, body: { targetKind: 'user', id: b.uid, reason: 'rude', block: true } })
      expect(res.status).toBe(200)
      expect((await h.db.doc(`users/${a.uid}/blocks/${b.uid}`).get()).data()).toEqual({ createdAt: SEED.now })
      expect((await h.db.doc(`friendships/${fid}`).get()).exists).toBe(false)
      await expectError(await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'qr' } }), 403, 'forbidden')
    })
    it('is 400 for blocking yourself or an invalid report', async () => {
      const a = await dancer(h)
      await expectError(await call(h, 'POST', '/reports', { token: a.idToken, body: { targetKind: 'user', id: a.uid, reason: 'x', block: true } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/reports', { token: a.idToken, body: { targetKind: 'user', id: 'u_x', reason: '' } }), 400, 'bad_request')
    })
  })

  describe('POST /push/register', () => {
    it('creates settings with the token when there are none', async () => {
      const a = await dancer(h)
      const res = await call(h, 'POST', '/push/register', { token: a.idToken, body: { token: 'tok-1' } })
      expect(OkRes.parse(await res.json())).toEqual({ ok: true })
      const s = SettingsDoc.parse((await h.db.doc(`users/${a.uid}/private/settings`).get()).data())
      expect(s.pushTokens).toEqual(['tok-1'])
      expect(s.reminders.push).toBe(false)
    })
    it('dedupes and keeps the 10 newest', async () => {
      const a = await dancer(h)
      await h.db.doc(`users/${a.uid}/private/settings`).set({ ...SEED.settings.u_me, pushTokens: ['old'] })
      for (let i = 0; i < 12; i++) await call(h, 'POST', '/push/register', { token: a.idToken, body: { token: `t${i}` } })
      await call(h, 'POST', '/push/register', { token: a.idToken, body: { token: 't5' } })
      const s = SettingsDoc.parse((await h.db.doc(`users/${a.uid}/private/settings`).get()).data())
      expect(s.pushTokens).toEqual(['t2', 't3', 't4', 't6', 't7', 't8', 't9', 't10', 't11', 't5'])
      expect(s.reminders).toEqual(SEED.settings.u_me.reminders)
    })
    it('is 400 for an empty token', async () => {
      const a = await dancer(h)
      await expectError(await call(h, 'POST', '/push/register', { token: a.idToken, body: { token: '' } }), 400, 'bad_request')
    })
  })
})
