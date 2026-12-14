// Event hours, the geofence and geohash neighbours. One table of cases runs
// through both copies (the web's, for the fake client and the Tonight tab, and
// the api's), so the two always agree.
import { describe, expect, it } from 'vitest'
import { SEED, geohash } from '@8bit/shared'
import * as webTime from '../src/features/social/eventTime.ts'
import * as webGeo from '../src/features/social/geo.ts'
import * as apiTime from '../../../services/api/src/social/time.ts'
import * as apiGeo from '../../../services/api/src/social/geo.ts'
import { clock, days, duration, when } from '../src/features/social/format.ts'

const bop = SEED.events.ev_bop // Thursdays 20:00–23:30, America/New_York
const late = { schedule: 'FREQ=WEEKLY;BYDAY=FR', startTime: '21:00', endTime: '01:00', tz: 'America/New_York' }

for (const [name, T, G] of [['web', webTime, webGeo], ['api', apiTime, apiGeo]] as const) {
  describe(`event time and geo (${name})`, () => {
    it('reads weekly and daily rules', () => {
      expect([...T.parseRule('FREQ=WEEKLY;BYDAY=TH').days]).toEqual([4])
      expect([...T.parseRule('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR').days].sort()).toEqual([1, 3, 5])
      expect(T.parseRule('FREQ=DAILY').days.size).toBe(7)
      expect(T.parseRule('FREQ=MONTHLY;BYDAY=1TH').days.size).toBe(0)
      expect(T.parseRule('FREQ=WEEKLY').days.size).toBe(0)
    })
    it('turns wall-clock times into instants, across DST', () => {
      expect(T.zonedTime('2026-12-17', '20:00', 'America/New_York').toISOString()).toBe('2026-12-18T01:00:00.000Z')
      expect(T.zonedTime('2026-07-16', '20:00', 'America/New_York').toISOString()).toBe('2026-07-17T00:00:00.000Z')
      expect(T.zonedTime('2026-12-17', '20:00', 'Asia/Kolkata').toISOString()).toBe('2026-12-17T14:30:00.000Z')
    })
    it('is on during the hours plus an hour of grace, only on its day', () => {
      const at = (iso: string) => T.currentOccurrence(bop, new Date(iso))
      expect(at('2026-12-18T02:00:00Z')?.day).toBe('2026-12-17') // Thu 21:00
      expect(at('2026-12-18T00:00:00Z')?.day).toBe('2026-12-17') // Thu 19:00, grace before
      expect(at('2026-12-17T23:59:00Z')).toBeNull() // Thu 18:59
      expect(at('2026-12-18T05:30:00Z')?.day).toBe('2026-12-17') // Fri 00:30, grace after
      expect(at('2026-12-18T05:31:00Z')).toBeNull()
      expect(at(SEED.now)).toBeNull() // Monday
    })
    it('handles events that run past midnight', () => {
      const o = T.currentOccurrence(late, new Date('2026-12-19T05:30:00Z')) // Sat 00:30
      expect(o?.day).toBe('2026-12-18')
      expect(o?.end.toISOString()).toBe('2026-12-19T06:00:00.000Z')
    })
    it('files check-ins under the night and expires them 2 h after the end', () => {
      expect(T.checkinSlot(bop, new Date('2026-12-18T02:00:00Z'))).toEqual({ day: '2026-12-17', expiresAt: new Date('2026-12-18T06:30:00Z') })
      // Thursday before it starts: tonight's occurrence.
      expect(T.checkinSlot(bop, new Date('2026-12-17T15:00:00Z')).day).toBe('2026-12-17')
      expect(T.tonight(bop, new Date('2026-12-17T15:00:00Z'))?.day).toBe('2026-12-17')
      // An off night: today, at least 2 h from now.
      const s = T.checkinSlot(bop, new Date(SEED.now))
      expect(s.day).toBe('2026-12-14')
      expect(s.expiresAt.getTime()).toBeGreaterThanOrEqual(Date.parse(SEED.now) + 2 * 3600_000)
      expect(T.tonight(bop, new Date(SEED.now))).toBeNull()
    })
    it('measures the geofence with haversine', () => {
      const v = bop.geo
      expect(G.distanceM(v, v)).toBe(0)
      expect(G.distanceM(v, { lat: v.lat + 0.0025, lng: v.lng })).toBeLessThan(G.GEOFENCE_M)
      expect(G.distanceM(v, { lat: v.lat + 0.0035, lng: v.lng })).toBeGreaterThan(G.GEOFENCE_M)
      expect(Math.round(G.distanceM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) / 1000)).toBe(111)
    })
    it('finds the 8 neighbouring cells', () => {
      const n = G.neighbours('dqcjv8')
      expect(n).toHaveLength(8)
      expect(new Set(n).size).toBe(8)
      // Every point just outside the cell lands in one of them.
      const b = G.bounds('dqcjv8')
      const eps = 1e-6
      for (const lat of [b.lat[0] - eps, (b.lat[0] + b.lat[1]) / 2, b.lat[1] + eps]) {
        for (const lng of [b.lng[0] - eps, (b.lng[0] + b.lng[1]) / 2, b.lng[1] + eps]) {
          const c = geohash.encode(lat, lng, 6)
          expect(c === 'dqcjv8' || n.includes(c)).toBe(true)
        }
      }
      // Wraps at the date line; drops the missing row at a pole.
      expect(G.neighbours(geohash.encode(0, 179.999, 6)).some((c) => c.startsWith('8'))).toBe(true)
      expect(G.neighbours(geohash.encode(89.999, 0, 6))).toHaveLength(5)
    })
  })
}

describe('schedule words', () => {
  it('formats times, days and countdowns', () => {
    expect(clock('20:00')).toBe('8 pm')
    expect(clock('23:30')).toBe('11:30 pm')
    expect(clock('00:00')).toBe('midnight')
    expect(clock('12:00')).toBe('noon')
    expect(clock('09:05')).toBe('9:05 am')
    expect(days('FREQ=WEEKLY;BYDAY=TU,TH')).toBe('Tuesdays and Thursdays')
    expect(days('FREQ=DAILY')).toBe('Every day')
    expect(when(bop)).toBe('Thursdays · 8 pm to 11:30 pm')
    expect(duration(2 * 3600_000 + 41 * 60_000)).toBe('2 h 41 min')
    expect(duration(30_000)).toBe('less than a minute')
  })
})

describe('the fake client follows the same check-in and nearby rules', async () => {
  const { createFakeClient } = await import('../src/data/fake.ts')
  const thursday = new Date('2026-12-18T02:00:00Z') // Bop Night, 21:00 local
  const venue = { lat: bop.geo.lat, lng: bop.geo.lng }

  it('accepts "here" at the venue during the hours, refuses it elsewhere or off-hours, always takes "home"', async () => {
    let t = thursday
    const c = createFakeClient({ now: () => t })
    await expect(c.checkin({ eventId: 'ev_bop', status: 'here' })).rejects.toMatchObject({ code: 'bad_request' })
    await expect(c.checkin({ eventId: 'ev_bop', status: 'here', lat: venue.lat + 0.01, lng: venue.lng })).rejects.toMatchObject({ code: 'bad_request' })
    const ok = await c.checkin({ eventId: 'ev_bop', status: 'here', ...venue })
    expect(ok).toEqual({ status: 'here', expiresAt: '2026-12-18T06:30:00.000Z' })
    expect(c.db.checkins['ev_bop_2026-12-17/u_me']).toEqual({ status: 'here', expiresAt: '2026-12-18T06:30:00.000Z' })
    t = new Date('2026-12-18T18:00:00Z') // Friday afternoon
    await expect(c.checkin({ eventId: 'ev_bop', status: 'here', ...venue })).rejects.toMatchObject({ code: 'bad_request' })
    expect((await c.checkin({ eventId: 'ev_bop', status: 'home' })).status).toBe('home')
  })

  it('shows friends checked in tonight, and tags nearby with the event', async () => {
    const c = createFakeClient({ now: () => thursday })
    c.db.checkins['ev_bop_2026-12-17/u_maya'] = { status: 'home', expiresAt: '2026-12-18T06:30:00.000Z' }
    c.db.checkins['ev_bop_2026-12-17/u_omar'] = { status: 'here', expiresAt: '2026-12-18T06:30:00.000Z' }
    await c.checkin({ eventId: 'ev_bop', status: 'here', ...venue })
    expect(await c.eventNight('ev_bop')).toEqual({ eventId: 'ev_bop', day: '2026-12-17', mine: 'here', friends: [{ uid: 'u_maya', status: 'home' }] })
    const on = await c.setNearby({ ...venue, on: true })
    expect(c.db.nearby.u_me).toEqual({ geohash6: 'dqcjv8', eventId: 'ev_bop', expiresAt: '2026-12-18T05:00:00.000Z' })
    expect(on.on).toBe(true)
  })

  it('only shows people while both share and neither has expired, and never blocked pairs', async () => {
    let t = new Date(SEED.now)
    const c = createFakeClient({ now: () => t })
    const on = await c.setNearby({ ...venue, on: true })
    expect(on.people.map((p) => [p.handle, p.where])).toEqual([['priya', 'here'], ['sam', 'close']])
    c.db.blocks['u_sam/u_me'] = { createdAt: SEED.now }
    expect((await c.nearby()).people.map((p) => p.handle)).toEqual(['priya'])
    t = new Date(Date.parse(SEED.now) + 3 * 3600_000 + 60_000)
    expect(await c.nearby()).toEqual({ on: false, expiresAt: null, people: [] })
    expect(c.db.nearby.u_me).toBeUndefined()
  })
})
