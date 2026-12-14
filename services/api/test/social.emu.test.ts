// WS-SOCIAL against the emulators: check-ins (geofence and hours), nearby
// (geohash only, both sharing, expiry on a fake clock, blocks), pokes (friends
// only, one a day, push with token pruning), and a scan of the whole database
// for coordinates.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getAuth } from 'firebase-admin/auth'
import { Timestamp } from 'firebase-admin/firestore'
import { CheckinRes, NearbyRes, PokeRes, SEED, friendshipId } from '@8bit/shared'
import type { EventDoc } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import type { PushMessage, PushSender } from '../src/social/push.ts'
import { call, dancer, expectError, harness, hasEmulator, rand, type Harness } from './emu.ts'
import { allDocs, coordinateFields } from './scan.ts'

const THU_9PM = '2026-12-18T02:00:00.000Z' // Bop Night, 21:00 in New York

describe.skipIf(!hasEmulator)('social api (emulator)', () => {
  let base: Harness
  let app: ReturnType<typeof createApp>
  let clock = new Date(THU_9PM)
  const sent: { tokens: string[]; msg: PushMessage }[] = []
  let dead: string[] = []
  const push: PushSender = {
    async send(tokens, msg) {
      sent.push({ tokens, msg })
      return { invalid: tokens.filter((t) => dead.includes(t)) }
    },
  }
  const eventId = `ev_${rand()}`
  const event: EventDoc = { ...SEED.events.ev_bop, code: `B${rand(6).toUpperCase()}` }
  const venue = { lat: event.geo.lat, lng: event.geo.lng }
  const req = (method: string, path: string, token: string, body?: unknown) =>
    call({ ...base, app }, method, path, { token, body })

  beforeAll(async () => {
    base = harness()
    app = createApp({
      db: base.db, auth: getAuth(base.admin), log: () => {}, push,
      rateLimit: { capacity: 1000, refillPerSec: 100 }, now: () => clock,
    })
    await base.db.doc(`events/${eventId}`).set(event)
  })
  afterAll(async () => {
    await base?.close()
  })

  describe('POST /checkins', () => {
    it('takes "here" at the venue during the hours, stored with a Timestamp expiresAt', async () => {
      clock = new Date(THU_9PM)
      const a = await dancer(base)
      const res = await req('POST', '/checkins', a.idToken, { eventId, status: 'here', ...venue })
      expect(res.status).toBe(200)
      const body = CheckinRes.parse(await res.json())
      expect(body).toEqual({ status: 'here', expiresAt: '2026-12-18T06:30:00.000Z' })
      const doc = await base.db.doc(`checkins/${eventId}_2026-12-17/people/${a.uid}`).get()
      expect(doc.get('expiresAt')).toBeInstanceOf(Timestamp)
      expect((doc.get('expiresAt') as Timestamp).toDate().toISOString()).toBe(body.expiresAt)
      expect(Object.keys(doc.data()!).sort()).toEqual(['expiresAt', 'status'])
      // Within the grace hour after the end, and 250 m away, still fine.
      clock = new Date('2026-12-18T05:20:00Z')
      const near = { lat: venue.lat + 0.00225, lng: venue.lng }
      expect((await req('POST', '/checkins', a.idToken, { eventId, status: 'here', ...near })).status).toBe(200)
    })

    it('rejects "here" outside the geofence or outside the hours with a reason, and allows "home"', async () => {
      const a = await dancer(base)
      clock = new Date(THU_9PM)
      const far = { lat: venue.lat + 0.01, lng: venue.lng } // about 1.1 km north
      const e1 = await expectError(await req('POST', '/checkins', a.idToken, { eventId, status: 'here', ...far }), 400, 'bad_request')
      expect(e1.error.details).toEqual({ reason: 'outside_geofence' })
      expect((await req('POST', '/checkins', a.idToken, { eventId, status: 'home' })).status).toBe(200)

      for (const off of ['2026-12-17T23:30:00Z', '2026-12-18T05:45:00Z', SEED.now]) {
        clock = new Date(off)
        const e2 = await expectError(await req('POST', '/checkins', a.idToken, { eventId, status: 'here', ...venue }), 400, 'bad_request')
        expect(e2.error.details).toEqual({ reason: 'outside_hours' })
        const home = CheckinRes.parse(await (await req('POST', '/checkins', a.idToken, { eventId, status: 'home' })).json())
        expect(home.status).toBe('home')
        expect(Date.parse(home.expiresAt)).toBeGreaterThan(clock.getTime())
      }
      clock = new Date(THU_9PM)
      const e3 = await expectError(await req('POST', '/checkins', a.idToken, { eventId, status: 'here' }), 400, 'bad_request')
      expect(e3.error.details).toEqual({ reason: 'location_needed' })
      await expectError(await req('POST', '/checkins', a.idToken, { eventId: 'ev_nope', status: 'home' }), 404, 'not_found')
    })
  })

  describe('nearby', () => {
    it('two people in the same place see each other only while both share; off or 3 h later they are gone', async () => {
      clock = new Date(THU_9PM)
      const a = await dancer(base)
      const b = await dancer(base)
      const on = (t: string, p = venue) => req('POST', '/nearby', t, { ...p, on: true })
      const off = (t: string) => req('POST', '/nearby', t, { lat: 0, lng: 0, on: false })
      const get = async (t: string) => NearbyRes.parse(await (await req('GET', '/nearby', t)).json())
      const sees = async (t: string, other: string) => (await get(t)).people.some((p) => p.uid === other)

      const first = NearbyRes.parse(await (await on(a.idToken)).json())
      expect(first.on).toBe(true)
      expect(first.expiresAt).toBe('2026-12-18T05:00:00.000Z')
      expect(first.people.some((p) => p.uid === b.uid)).toBe(false) // b isn't sharing
      await on(b.idToken, { lat: venue.lat + 0.0005, lng: venue.lng + 0.0005 })
      expect(await sees(a.idToken, b.uid)).toBe(true)
      expect(await sees(b.idToken, a.uid)).toBe(true)
      const person = (await get(a.idToken)).people.find((p) => p.uid === b.uid)!
      expect(person).toMatchObject({ handle: b.handle, isFriend: false })

      // The stored document: the cell and the expiry, nothing else.
      const doc = await base.db.doc(`nearby/${a.uid}`).get()
      expect(Object.keys(doc.data()!).sort()).toEqual(['expiresAt', 'geohash6'])
      expect(doc.get('expiresAt')).toBeInstanceOf(Timestamp)

      // Off: b disappears for a, and b (still on) no longer sees a.
      await off(b.idToken)
      expect(await sees(a.idToken, b.uid)).toBe(false)
      expect(await get(b.idToken)).toEqual({ on: false, expiresAt: null, people: [] })
      expect((await base.db.doc(`nearby/${b.uid}`).get()).exists).toBe(false)

      // Both on again, then the clock moves past 3 h: both are off.
      await on(b.idToken)
      expect(await sees(a.idToken, b.uid)).toBe(true)
      clock = new Date(Date.parse(THU_9PM) + 3 * 3600_000 + 60_000)
      expect(await get(a.idToken)).toEqual({ on: false, expiresAt: null, people: [] })
      expect(await sees(b.idToken, a.uid)).toBe(false)
    })

    it('marks neighbouring cells as close, the same event as event, friends as friends, and hides blocked pairs', async () => {
      clock = new Date(THU_9PM)
      const [a, b, c, d] = await Promise.all([dancer(base), dancer(base), dancer(base), dancer(base)])
      await base.db.doc(`friendships/${friendshipId(a.uid, c.uid)}`).set({
        a: a.uid < c.uid ? a.uid : c.uid, b: a.uid < c.uid ? c.uid : a.uid, via: 'qr', createdAt: SEED.now,
      })
      // a and c check in here, so their nearby documents carry the event.
      for (const u of [a, c]) await req('POST', '/checkins', u.idToken, { eventId, status: 'here', ...venue })
      await req('POST', '/nearby', a.idToken, { ...venue, on: true })
      await req('POST', '/nearby', c.idToken, { ...venue, on: true })
      expect((await base.db.doc(`nearby/${a.uid}`).get()).get('eventId')).toBe(eventId)
      // b is one cell east (about 1.1 km): close. d is far away: never.
      await req('POST', '/nearby', b.idToken, { lat: venue.lat, lng: venue.lng + 0.011, on: true })
      await req('POST', '/nearby', d.idToken, { lat: 40.7, lng: -74, on: true })
      const res = NearbyRes.parse(await (await req('GET', '/nearby', a.idToken)).json())
      const mine = Object.fromEntries(res.people.filter((p) => [b.uid, c.uid, d.uid].includes(p.uid)).map((p) => [p.uid, p]))
      expect(mine[c.uid]).toMatchObject({ where: 'event', isFriend: true })
      expect(mine[b.uid]).toMatchObject({ where: 'close', isFriend: false })
      expect(mine[d.uid]).toBeUndefined()

      await base.db.doc(`users/${b.uid}/blocks/${a.uid}`).set({ createdAt: SEED.now })
      const after = NearbyRes.parse(await (await req('GET', '/nearby', a.idToken)).json())
      expect(after.people.some((p) => p.uid === b.uid)).toBe(false)
      const theirs = NearbyRes.parse(await (await req('GET', '/nearby', b.idToken)).json())
      expect(theirs.people.some((p) => p.uid === a.uid)).toBe(false)
    })

    it('reads older ISO-string expiries too, and validates the body', async () => {
      clock = new Date(THU_9PM)
      const a = await dancer(base)
      const b = await dancer(base)
      await base.db.doc(`nearby/${b.uid}`).set({ geohash6: 'dqcjv8', expiresAt: '2026-12-18T04:00:00.000Z' })
      await req('POST', '/nearby', a.idToken, { ...venue, on: true })
      expect(NearbyRes.parse(await (await req('GET', '/nearby', a.idToken)).json()).people.some((p) => p.uid === b.uid)).toBe(true)
      await expectError(await req('POST', '/nearby', a.idToken, { lat: 91, lng: 0, on: true }), 400, 'bad_request')
    })
  })

  describe('POST /pokes', () => {
    it('friends only, one per friend per day, with a gentle push and dead tokens pruned', async () => {
      clock = new Date(THU_9PM)
      const a = await dancer(base, { displayName: 'Maya' })
      const b = await dancer(base)
      const stranger = await dancer(base)
      await base.db.doc(`friendships/${friendshipId(a.uid, b.uid)}`).set({
        a: a.uid < b.uid ? a.uid : b.uid, b: a.uid < b.uid ? b.uid : a.uid, via: 'qr', createdAt: SEED.now,
      })
      await base.db.doc(`users/${b.uid}/private/settings`).set({
        pushTokens: ['good-token', 'dead-token'], locationConsent: false,
        reminders: { push: true, days: [], time: '18:30', tz: 'America/New_York' },
      })
      dead = ['dead-token']

      await expectError(await req('POST', '/pokes', a.idToken, { to: stranger.uid }), 403, 'forbidden')
      await expectError(await req('POST', '/pokes', a.idToken, { to: a.uid }), 400, 'bad_request')
      await expectError(await req('POST', '/pokes', a.idToken, { to: b.uid, eventId: 'ev_nope' }), 404, 'not_found')

      const res = await req('POST', '/pokes', a.idToken, { to: b.uid, eventId })
      expect(res.status).toBe(200)
      const { id } = PokeRes.parse(await res.json())
      const poke = await base.db.doc(`pokes/${id}`).get()
      expect(poke.data()).toEqual({ from: a.uid, to: b.uid, eventId, createdAt: THU_9PM })
      const last = sent.at(-1)!
      expect(last.tokens).toEqual(['good-token', 'dead-token'])
      expect(last.msg).toMatchObject({ title: 'Maya poked you from Bop Night', url: `/e/${eventId}` })
      expect(`${last.msg.title} ${last.msg.body}`).not.toMatch(/missed|haven.t|streak/i)
      expect((await base.db.doc(`users/${b.uid}/private/settings`).get()).get('pushTokens')).toEqual(['good-token'])

      // A second poke the same (UTC) day: 429, with or without an event.
      clock = new Date('2026-12-18T20:00:00Z')
      await expectError(await req('POST', '/pokes', a.idToken, { to: b.uid }), 429, 'rate_limited')
      // The next day it works again, and a failing push doesn't fail the poke.
      clock = new Date('2026-12-19T02:00:00Z')
      const broken: PushSender = { send: async () => { throw new Error('fcm down') } }
      const app2 = createApp({ db: base.db, auth: getAuth(base.admin), log: () => {}, push: broken, now: () => clock })
      const again = await call({ ...base, app: app2 }, 'POST', '/pokes', { token: a.idToken, body: { to: b.uid } })
      expect(again.status).toBe(200)
      // b pokes back once; the sender's own timezone sets the day.
      await base.db.doc(`users/${b.uid}/private/settings`).update({ pushTokens: [] })
      expect((await req('POST', '/pokes', b.idToken, { to: a.uid })).status).toBe(200)
      await expectError(await req('POST', '/pokes', b.idToken, { to: a.uid }), 429, 'rate_limited')
    })
  })

  it('no lat or lng anywhere in Firestore, and nearby documents hold only geohash6, expiresAt and eventId', async () => {
    const docs = await allDocs(base.db)
    expect(docs.length).toBeGreaterThan(0)
    expect(coordinateFields(docs)).toEqual([])
    const nearby = docs.filter((d) => /^nearby\/[^/]+$/.test(d.path))
    expect(nearby.length).toBeGreaterThan(0)
    for (const d of nearby) {
      for (const k of Object.keys(d.data)) expect(['geohash6', 'expiresAt', 'eventId']).toContain(k)
      expect(d.data.geohash6).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{6}$/)
    }
    // The checker itself finds a planted coordinate, but not an event's venue.
    expect(coordinateFields([{ path: 'x/y', data: { a: { lat: 1 } } }, { path: 'events/e', data: { geo: { lat: 1, lng: 2 } } }])).toEqual(['x/y.a.lat'])
  })
})
