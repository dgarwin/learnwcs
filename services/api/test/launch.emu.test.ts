// WS-LAUNCH against the emulators: block and unblock (and that neither side
// can friend the other), the admin review list (claim-gated,
// dismiss and hide), share ids, and deleting an account.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getAuth } from 'firebase-admin/auth'
import { SEED, friendshipId } from '@8bit/shared'
import type { ItemDoc } from '@8bit/shared'
import type { AdminReportsRes } from '../src/routes/admin.ts'
import { resetAdminListCache } from '../src/routes/admin.ts'
import { AdminEvent, AdminEventsRes, AdminPeopleRes } from '@8bit/shared'
import type { BlocksRes } from '../src/routes/blocks.ts'
import { call, dancer, expectError, harness, hasEmulator, rand, type Harness } from './emu.ts'

/** A fresh ID token for an emulator user (after custom claims change). */
async function signIn(email: string, password: string): Promise<string> {
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  )
  return ((await res.json()) as { idToken: string }).idToken
}

const item = (owner: string, over: Partial<ItemDoc> = {}): ItemDoc => ({
  ...SEED.items[Object.keys(SEED.items)[0]], owner: { kind: 'user', id: owner }, title: `Clip ${rand(4)}`,
  visibility: 'friends', createdAt: SEED.now, ...over,
})

describe.skipIf(!hasEmulator)('WS-LAUNCH api (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  describe('blocks', () => {
    it('blocking ends the friendship; then neither side can friend the other', async () => {
      const a = await dancer(h)
      const b = await dancer(h)
      expect((await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } })).status).toBe(200)
      const pair = friendshipId(a.uid, b.uid)
      expect((await h.db.doc(`friendships/${pair}`).get()).exists).toBe(true)

      expect((await call(h, 'POST', '/blocks', { token: a.idToken, body: { uid: b.uid } })).status).toBe(200)
      expect((await h.db.doc(`friendships/${pair}`).get()).exists).toBe(false)
      expect((await h.db.doc(`users/${a.uid}/blocks/${b.uid}`).get()).exists).toBe(true)

      await expectError(await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } }), 403, 'forbidden')
      await expectError(await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'link' } }), 403, 'forbidden')
      expect((await h.db.doc(`friendships/${pair}`).get()).exists).toBe(false)
    })

    it('lists who I blocked with their name and sprite; unblock lets us be friends again', async () => {
      const a = await dancer(h)
      const b = await dancer(h, { displayName: 'Blocky' })
      await call(h, 'POST', '/blocks', { token: a.idToken, body: { uid: b.uid } })
      const list = (await (await call(h, 'GET', '/blocks', { token: a.idToken })).json()) as BlocksRes
      expect(list.blocked).toHaveLength(1)
      expect(list.blocked[0]).toMatchObject({ uid: b.uid, handle: b.handle, displayName: 'Blocky' })
      expect(list.blocked[0].sprite).toBeDefined()
      // The blocked person sees nothing of it.
      expect(((await (await call(h, 'GET', '/blocks', { token: b.idToken })).json()) as BlocksRes).blocked).toEqual([])

      expect((await call(h, 'DELETE', `/blocks/${b.uid}`, { token: a.idToken })).status).toBe(200)
      expect(((await (await call(h, 'GET', '/blocks', { token: a.idToken })).json()) as BlocksRes).blocked).toEqual([])
      expect((await call(h, 'POST', '/friends', { token: b.idToken, body: { handle: a.handle, via: 'qr' } })).status).toBe(200)
    })

    it('report with block: true does both', async () => {
      const a = await dancer(h)
      const b = await dancer(h)
      await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } })
      const res = await call(h, 'POST', '/reports', { token: a.idToken, body: { targetKind: 'user', id: b.uid, reason: 'rude', block: true } })
      expect(res.status).toBe(200)
      expect((await h.db.doc(`users/${a.uid}/blocks/${b.uid}`).get()).exists).toBe(true)
    })
  })

  describe('bug reports', () => {
    const context = { version: 'b1', screens: ['/train', '/settings/bug'], errors: ['TypeError: x is undefined'], device: 'test phone', viewport: '390x844' }
    it('a dancer sends one; admins list and close it; it goes with the account', async () => {
      const mod = await dancer(h)
      const a = await dancer(h)
      await getAuth(h.admin).setCustomUserClaims(mod.uid, { admin: true })
      const modToken = await signIn(mod.email, mod.password)

      await expectError(await call(h, 'POST', '/bugs', { token: a.idToken, body: { text: '   ', context } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/bugs', { body: { text: 'no token', context } }), 401, 'unauthenticated')
      expect((await call(h, 'POST', '/bugs', { token: a.idToken, body: { text: 'Hard turns grey', context } })).status).toBe(200)

      await expectError(await call(h, 'GET', '/admin/bugs', { token: a.idToken }), 403, 'forbidden')
      const { bugs } = (await (await call(h, 'GET', '/admin/bugs', { token: modToken })).json()) as { bugs: { id: string; from: string; handle?: string; text: string; context: unknown }[] }
      const mine = bugs.find((b) => b.from === a.uid)!
      expect(mine).toMatchObject({ text: 'Hard turns grey', handle: a.handle, context })

      expect((await call(h, 'POST', `/admin/bugs/${mine.id}`, { token: modToken, body: {} })).status).toBe(200)
      expect((await h.db.doc(`bugReports/${mine.id}`).get()).exists).toBe(false)

      await call(h, 'POST', '/bugs', { token: a.idToken, body: { text: 'Another', context } })
      expect((await call(h, 'DELETE', '/account', { token: a.idToken })).status).toBe(200)
      expect((await h.db.collection('bugReports').where('from', '==', a.uid).get()).size).toBe(0)
    })
  })

  describe('share links', () => {
    const drills = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Drill ${i + 1}`, text: 'Small anchors.', seconds: 60 }))
    it('a dancer makes one anyone can read; sharing again keeps it; others get their own; it goes with the account', async () => {
      const a = await dancer(h)
      const b = await dancer(h)
      const body = { id: 'c-ci_test', kind: 'collection', title: 'Warm-up', drills: drills(30) }
      await expectError(await call(h, 'POST', '/shares', { body }), 401, 'unauthenticated')
      await expectError(await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, drills: drills(31) } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, kind: 'drill' } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, id: '../x' } }), 400, 'bad_request')
      await expectError(await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, drills: [{ title: 'x', url: 'https://evil.example/v' }] } }), 400, 'bad_request')

      const first = (await (await call(h, 'POST', '/shares', { token: a.idToken, body })).json()) as { id: string }
      expect(first.id).toBe('c-ci_test')
      const doc = (await h.db.doc('shares/c-ci_test').get()).data()!
      expect(doc).toMatchObject({ kind: 'collection', owner: a.uid, title: 'Warm-up', by: { handle: a.handle } })
      expect(doc.drills).toHaveLength(30)
      const again = (await (await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, title: 'Warm-up 2' } })).json()) as { id: string }
      expect(again.id).toBe('c-ci_test')
      const theirs = (await (await call(h, 'POST', '/shares', { token: b.idToken, body })).json()) as { id: string }
      expect(theirs.id).not.toBe('c-ci_test')
      expect((await h.db.doc('shares/c-ci_test').get()).data()).toMatchObject({ owner: a.uid, title: 'Warm-up 2' })

      // Making it private takes your own link down; not someone else's.
      await expectError(await call(h, 'DELETE', `/shares/${theirs.id}`), 401, 'unauthenticated')
      await expectError(await call(h, 'DELETE', '/shares/..%2Fx', { token: a.idToken }), 400, 'bad_request')
      expect((await call(h, 'DELETE', `/shares/${theirs.id}`, { token: a.idToken })).status).toBe(200)
      expect((await h.db.doc(`shares/${theirs.id}`).get()).exists).toBe(true)
      const extra = (await (await call(h, 'POST', '/shares', { token: a.idToken, body: { ...body, id: 'c-extra' } })).json()) as { id: string }
      expect((await call(h, 'DELETE', `/shares/${extra.id}`, { token: a.idToken })).status).toBe(200)
      expect((await h.db.doc(`shares/${extra.id}`).get()).exists).toBe(false)
      expect((await call(h, 'DELETE', '/shares/c-never', { token: a.idToken })).status).toBe(200)

      expect((await call(h, 'DELETE', '/account', { token: a.idToken })).status).toBe(200)
      expect((await h.db.doc('shares/c-ci_test').get()).exists).toBe(false)
      expect((await h.db.doc(`shares/${theirs.id}`).get()).exists).toBe(true)
    })
  })

  describe('admin review list', () => {
    it('shows reports to admins only, and dismiss or hide closes them', async () => {
      const mod = await dancer(h)
      const reporter = await dancer(h)
      const author = await dancer(h)
      await getAuth(h.admin).setCustomUserClaims(mod.uid, { admin: true })
      const modToken = await signIn(mod.email, mod.password)

      const bad = await h.db.collection('items').add(item(author.uid, { title: 'Spam spam', visibility: 'public' }))
      await call(h, 'POST', '/reports', { token: reporter.idToken, body: { targetKind: 'item', id: bad.id, reason: 'spam' } })
      await call(h, 'POST', '/reports', { token: reporter.idToken, body: { targetKind: 'user', id: author.uid, reason: 'odd' } })

      // A dancer without the claim (and with a stale token) is refused.
      await expectError(await call(h, 'GET', '/admin/reports', { token: reporter.idToken }), 403, 'forbidden')
      await expectError(await call(h, 'GET', '/admin/reports', { token: mod.idToken }), 403, 'forbidden')

      const list = (await (await call(h, 'GET', '/admin/reports', { token: modToken })).json()) as AdminReportsRes
      const onItem = list.reports.find((r) => r.targetId === bad.id)!
      const onUser = list.reports.find((r) => r.targetId === author.uid)!
      expect(onItem).toMatchObject({ targetKind: 'item', reason: 'spam', canHide: true, from: { uid: reporter.uid, handle: reporter.handle } })
      expect(onItem.target).toMatchObject({ label: 'drill: Spam spam', owner: `@${author.handle}` })
      expect(onUser).toMatchObject({ targetKind: 'user', canHide: false })

      // Hide moves the item out of sight and closes the report.
      expect((await call(h, 'POST', `/admin/reports/${onItem.id}`, { token: modToken, body: { action: 'hide' } })).status).toBe(200)
      expect((await h.db.doc(`items/${bad.id}`).get()).exists).toBe(false)
      expect((await h.db.doc(`hiddenContent/${bad.id}`).get()).get('doc.title')).toBe('Spam spam')
      expect((await h.db.doc(`reportsResolved/${onItem.id}`).get()).get('action')).toBe('hide')
      await expectError(await call(h, 'POST', `/admin/reports/${onItem.id}`, { token: modToken, body: { action: 'dismiss' } }), 404, 'not_found')

      // Hide is refused on a person; dismiss closes it and changes nothing else.
      await expectError(await call(h, 'POST', `/admin/reports/${onUser.id}`, { token: modToken, body: { action: 'hide' } }), 400, 'bad_request')
      expect((await call(h, 'POST', `/admin/reports/${onUser.id}`, { token: modToken, body: { action: 'dismiss' } })).status).toBe(200)
      expect((await h.db.doc(`users/${author.uid}`).get()).exists).toBe(true)
      const after = (await (await call(h, 'GET', '/admin/reports', { token: modToken })).json()) as AdminReportsRes
      expect(after.reports.some((r) => r.id === onItem.id || r.id === onUser.id)).toBe(false)
    })
  })

  describe('admin portal', () => {
    it('dances and coaches: admins by claim, or listed by verified email in config/admins', async () => {
      const mod = await dancer(h)
      const other = await dancer(h)
      const listed = await dancer(h)
      await getAuth(h.admin).setCustomUserClaims(mod.uid, { admin: true })
      const modToken = await signIn(mod.email, mod.password)
      await expectError(await call(h, 'GET', '/admin/events', { token: other.idToken }), 403, 'forbidden')

      // Dances: add one, the code is unique, then change it.
      const base = { name: 'Blues Night', schedule: 'FREQ=WEEKLY;BYDAY=MO', startTime: '20:00', endTime: '23:00', tz: 'America/New_York', venue: 'Hall', lat: 38.9, lng: -77, scene: 'dc', code: `B${rand(6).toUpperCase()}` }
      const made = AdminEvent.parse(await (await call(h, 'POST', '/admin/events', { token: modToken, body: base })).json())
      expect((await h.db.doc(`events/${made.id}`).get()).get('geo.geohash')).toHaveLength(6)
      await h.db.doc('events/ev_taken').set({ ...SEED.events.ev_bop, code: 'TAKEN1' })
      await expectError(await call(h, 'POST', '/admin/events', { token: modToken, body: { ...base, code: 'TAKEN1' } }), 409, 'conflict')
      expect((await call(h, 'POST', '/admin/events', { token: modToken, body: { ...base, id: made.id, name: 'Blues Monday' } })).status).toBe(200)
      expect((await h.db.doc(`events/${made.id}`).get()).get('name')).toBe('Blues Monday')
      const list = AdminEventsRes.parse(await (await call(h, 'GET', '/admin/events', { token: modToken })).json())
      expect(list.events.some((e) => e.id === made.id)).toBe(true)
      await expectError(await call(h, 'POST', '/admin/events', { token: modToken, body: { ...base, lat: 100 } }), 400, 'bad_request')

      // People: find by handle prefix, make a coach and back.
      const found = AdminPeopleRes.parse(await (await call(h, 'GET', `/admin/people?q=${other.handle.slice(0, 6)}`, { token: modToken })).json())
      expect(found.people.some((p) => p.uid === other.uid)).toBe(true)
      expect((await call(h, 'POST', `/admin/people/${other.uid}`, { token: modToken, body: { coach: true } })).status).toBe(200)
      expect((await h.db.doc(`users/${other.uid}`).get()).get('coach')).toBe(true)
      await call(h, 'POST', `/admin/people/${other.uid}`, { token: modToken, body: { coach: false } })
      expect((await h.db.doc(`users/${other.uid}`).get()).get('coach')).toBeUndefined()
      await expectError(await call(h, 'POST', '/admin/people/u_nobody_here', { token: modToken, body: { coach: true } }), 404, 'not_found')

      // config/admins: a verified email on the list gets in without the claim.
      await getAuth(h.admin).updateUser(listed.uid, { emailVerified: true })
      await h.db.doc('config/admins').set({ emails: [listed.email.toUpperCase()] })
      resetAdminListCache()
      const listedToken = await signIn(listed.email, listed.password)
      expect((await call(h, 'GET', '/admin/events', { token: listedToken })).status).toBe(200)
      await h.db.doc('config/admins').delete()
      resetAdminListCache()
    })
  })

  describe('share ids', () => {
    it('gives a stable, opaque board id that maps back for the og service', async () => {
      const a = await dancer(h)
      const one = (await (await call(h, 'POST', '/share/ids', { token: a.idToken })).json()) as { board: string }
      const two = (await (await call(h, 'POST', '/share/ids', { token: a.idToken })).json()) as { board: string }
      expect(one.board).toBe(two.board)
      expect(one.board).toMatch(/^friends-sb[0-9a-f]{32}$/)
      expect(one.board).not.toContain(a.uid)
      const map = await h.db.doc(`shareIds/${one.board.slice('friends-'.length)}`).get()
      expect(map.data()).toMatchObject({ uid: a.uid, kind: 'board' })
    })
  })

  describe('DELETE /account', () => {
    it('removes the profile, its subcollections, handle, content, friendships, pokes and the sign-in', async () => {
      const a = await dancer(h)
      const b = await dancer(h)
      await call(h, 'POST', '/friends', { token: a.idToken, body: { handle: b.handle, via: 'qr' } })
      // A poke from before pokes were removed: deleting the account still clears it.
      await h.db.collection('pokes').add({ from: b.uid, to: a.uid, createdAt: '2026-12-01T00:00:00.000Z' })
      await call(h, 'POST', '/share/ids', { token: a.idToken })
      const it1 = await h.db.collection('items').add(item(a.uid))
      const keep = await h.db.collection('items').add(item(b.uid))
      await h.db.doc(`users/${a.uid}/library/${keep.id}`).set({ kind: 'item', id: keep.id, tags: [], savedAt: SEED.now })
      await h.db.doc(`users/${a.uid}/private/settings`).set({ pushTokens: [], locationConsent: false, reminders: { push: false, days: [], time: '18:30', tz: 'UTC' } })
      await h.db.doc(`nearby/${a.uid}`).set({ geohash6: 'dqcjqc' })
      await h.db.doc(`locations/${a.uid}`).set({ geohash4: 'dqcj', label: 'Your area', setAt: '2026-12-14T18:00:00.000Z' })
      await h.db.doc(`leaderboards/local-${a.uid}`).set({ scope: `local-${a.uid}`, rows: [], updatedAt: '2026-12-14T18:00:00.000Z' })

      expect((await call(h, 'DELETE', '/account', { token: a.idToken })).status).toBe(200)

      expect((await h.db.doc(`users/${a.uid}`).get()).exists).toBe(false)
      expect((await h.db.doc(`users/${a.uid}/private/settings`).get()).exists).toBe(false)
      expect((await h.db.collection(`users/${a.uid}/library`).get()).empty).toBe(true)
      expect((await h.db.doc(`handles/${a.handle}`).get()).exists).toBe(false)
      expect((await h.db.doc(`items/${it1.id}`).get()).exists).toBe(false)
      expect((await h.db.doc(`items/${keep.id}`).get()).exists).toBe(true)
      expect((await h.db.doc(`friendships/${friendshipId(a.uid, b.uid)}`).get()).exists).toBe(false)
      expect((await h.db.collection('pokes').where('to', '==', a.uid).get()).empty).toBe(true)
      expect((await h.db.doc(`nearby/${a.uid}`).get()).exists).toBe(false)
      expect((await h.db.doc(`locations/${a.uid}`).get()).exists).toBe(false)
      expect((await h.db.doc(`leaderboards/local-${a.uid}`).get()).exists).toBe(false)
      expect((await h.db.collection('shareIds').where('uid', '==', a.uid).get()).empty).toBe(true)
      await expect(getAuth(h.admin).getUser(a.uid)).rejects.toThrow()
      // B is untouched.
      expect((await h.db.doc(`users/${b.uid}`).get()).exists).toBe(true)
    })
  })
})
