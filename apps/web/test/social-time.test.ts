// The words the social screens use for event times, and the fake client
// following the same check-in and nearby rules as the api (both use the one
// eventTime/geo module in packages/shared, tested there).
import { describe, expect, it } from 'vitest'
import { SEED } from '@8bit/shared'
import { clock, days, duration, when } from '../src/features/social/format.ts'

const bop = SEED.events.ev_bop // Thursdays 20:00–23:30, America/New_York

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
