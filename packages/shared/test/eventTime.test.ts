// Event hours, the geofence and geohash neighbours: the one copy the api, the
// fake client and the web app's Tonight tab and map all use.
import { describe, expect, it } from 'vitest'
import { SEED, eventTime, geo, geohash } from '../src/index.ts'

const bop = SEED.events.ev_bop // Thursdays 20:00–23:30, America/New_York
const late = { schedule: 'FREQ=WEEKLY;BYDAY=FR', startTime: '21:00', endTime: '01:00', tz: 'America/New_York' }

describe('event time and geo', () => {
  it('reads weekly and daily rules', () => {
    expect([...eventTime.parseRule('FREQ=WEEKLY;BYDAY=TH').days]).toEqual([4])
    expect([...eventTime.parseRule('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR').days].sort()).toEqual([1, 3, 5])
    expect(eventTime.parseRule('FREQ=DAILY').days.size).toBe(7)
    expect(eventTime.parseRule('FREQ=MONTHLY;BYDAY=1TH').days.size).toBe(0)
    expect(eventTime.parseRule('FREQ=WEEKLY').days.size).toBe(0)
  })
  it('turns wall-clock times into instants, across DST', () => {
    expect(eventTime.zonedTime('2026-12-17', '20:00', 'America/New_York').toISOString()).toBe('2026-12-18T01:00:00.000Z')
    expect(eventTime.zonedTime('2026-07-16', '20:00', 'America/New_York').toISOString()).toBe('2026-07-17T00:00:00.000Z')
    expect(eventTime.zonedTime('2026-12-17', '20:00', 'Asia/Kolkata').toISOString()).toBe('2026-12-17T14:30:00.000Z')
  })
  it('is on during the hours plus an hour of grace, only on its day', () => {
    const at = (iso: string) => eventTime.currentOccurrence(bop, new Date(iso))
    expect(at('2026-12-18T02:00:00Z')?.day).toBe('2026-12-17') // Thu 21:00
    expect(at('2026-12-18T00:00:00Z')?.day).toBe('2026-12-17') // Thu 19:00, grace before
    expect(at('2026-12-17T23:59:00Z')).toBeNull() // Thu 18:59
    expect(at('2026-12-18T05:30:00Z')?.day).toBe('2026-12-17') // Fri 00:30, grace after
    expect(at('2026-12-18T05:31:00Z')).toBeNull()
    expect(at(SEED.now)).toBeNull() // Monday
  })
  it('handles events that run past midnight', () => {
    const o = eventTime.currentOccurrence(late, new Date('2026-12-19T05:30:00Z')) // Sat 00:30
    expect(o?.day).toBe('2026-12-18')
    expect(o?.end.toISOString()).toBe('2026-12-19T06:00:00.000Z')
  })
  it('files check-ins under the night and expires them 2 h after the end', () => {
    expect(eventTime.checkinSlot(bop, new Date('2026-12-18T02:00:00Z'))).toEqual({ day: '2026-12-17', expiresAt: new Date('2026-12-18T06:30:00Z') })
    // Thursday before it starts: tonight's occurrence.
    expect(eventTime.checkinSlot(bop, new Date('2026-12-17T15:00:00Z')).day).toBe('2026-12-17')
    expect(eventTime.tonight(bop, new Date('2026-12-17T15:00:00Z'))?.day).toBe('2026-12-17')
    // An off night: today, at least 2 h from now.
    const s = eventTime.checkinSlot(bop, new Date(SEED.now))
    expect(s.day).toBe('2026-12-14')
    expect(s.expiresAt.getTime()).toBeGreaterThanOrEqual(Date.parse(SEED.now) + 2 * 3600_000)
    expect(eventTime.tonight(bop, new Date(SEED.now))).toBeNull()
  })
  it('measures the geofence with haversine', () => {
    const v = bop.geo
    expect(geo.distanceM(v, v)).toBe(0)
    expect(geo.distanceM(v, { lat: v.lat + 0.0025, lng: v.lng })).toBeLessThan(geo.GEOFENCE_M)
    expect(geo.distanceM(v, { lat: v.lat + 0.0035, lng: v.lng })).toBeGreaterThan(geo.GEOFENCE_M)
    expect(Math.round(geo.distanceM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) / 1000)).toBe(111)
  })
  it('finds the 8 neighbouring cells', () => {
    const n = geo.neighbours('dqcjv8')
    expect(n).toHaveLength(8)
    expect(new Set(n).size).toBe(8)
    // Every point just outside the cell lands in one of them.
    const b = geo.bounds('dqcjv8')
    const eps = 1e-6
    for (const lat of [b.lat[0] - eps, (b.lat[0] + b.lat[1]) / 2, b.lat[1] + eps]) {
      for (const lng of [b.lng[0] - eps, (b.lng[0] + b.lng[1]) / 2, b.lng[1] + eps]) {
        const c = geohash.encode(lat, lng, 6)
        expect(c === 'dqcjv8' || n.includes(c)).toBe(true)
      }
    }
    // Wraps at the date line; drops the missing row at a pole.
    expect(geo.neighbours(geohash.encode(0, 179.999, 6)).some((c) => c.startsWith('8'))).toBe(true)
    expect(geo.neighbours(geohash.encode(89.999, 0, 6))).toHaveLength(5)
  })
})

describe("the map's schedule label", () => {
  it('reads weekly and daily rules as a short line', () => {
    expect(eventTime.label({ schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:30' })).toBe('Thursdays · 8 pm–11:30 pm')
    expect(eventTime.label({ schedule: 'FREQ=DAILY', startTime: '12:00', endTime: '00:15' })).toBe('Every day · 12 pm–12:15 am')
  })
})
