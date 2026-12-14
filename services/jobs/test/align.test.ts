// alignToPreference across three timezones, including both DST changes.
import { describe, expect, it } from 'vitest'
import { alignToPreference, localDayKey, localHhmm, localWeekday, scheduleAfter, startOfLocalDay, zonedInstant } from '../src/reminders/align.ts'
import type { ReminderPrefs } from '../src/reminders/align.ts'

const ALL: ReminderPrefs['days'] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const at = (s: string) => new Date(s)
const p = (tz: string, time = '18:30', days = ALL): ReminderPrefs => ({ tz, time, days })

describe('alignToPreference', () => {
  const zones = [
    // 2027: US DST starts Mar 14, ends Nov 7. EU starts Mar 28, ends Oct 31. Tokyo has none.
    { tz: 'America/New_York', winter: -5, summer: -4, springDay: '2027-03-14', fallDay: '2027-11-07' },
    { tz: 'Europe/Berlin', winter: 1, summer: 2, springDay: '2027-03-28', fallDay: '2027-10-31' },
    { tz: 'Asia/Tokyo', winter: 9, summer: 9, springDay: '2027-03-14', fallDay: '2027-11-07' },
  ]
  for (const z of zones) {
    describe(z.tz, () => {
      it('before the time today: later today', () => {
        // 10:00 local on Wed 2027-01-13
        const t = zonedInstant(2027, 1, 13, 10, 0, z.tz)
        const r = alignToPreference(t, p(z.tz))!
        expect(localDayKey(r, z.tz)).toBe('2027-01-13')
        expect(localHhmm(r, z.tz)).toBe('18:30')
        expect(r.getTime() - t.getTime()).toBe(8.5 * 3600_000)
      })
      it('exactly at the time: now', () => {
        const t = zonedInstant(2027, 1, 13, 18, 30, z.tz)
        expect(alignToPreference(t, p(z.tz))!.getTime()).toBe(t.getTime())
      })
      it('after the time today: tomorrow', () => {
        const t = zonedInstant(2027, 1, 13, 21, 0, z.tz)
        const r = alignToPreference(t, p(z.tz))!
        expect(localDayKey(r, z.tz)).toBe('2027-01-14')
        expect(localHhmm(r, z.tz)).toBe('18:30')
      })
      it('only the chosen weekdays', () => {
        // Wed 21:00 with Mon and Fri chosen → Fri
        const t = zonedInstant(2027, 1, 13, 21, 0, z.tz)
        const r = alignToPreference(t, p(z.tz, '07:15', ['mon', 'fri']))!
        expect(localWeekday(r, z.tz)).toBe('fri')
        expect(localDayKey(r, z.tz)).toBe('2027-01-15')
        expect(localHhmm(r, z.tz)).toBe('07:15')
        // Fri 08:00 with only Fri chosen → next Fri
        const f = zonedInstant(2027, 1, 15, 8, 0, z.tz)
        expect(localDayKey(alignToPreference(f, p(z.tz, '07:15', ['fri']))!, z.tz)).toBe('2027-01-22')
      })
      it('keeps the local time across the spring DST change', () => {
        const [y, m, d] = z.springDay.split('-').map(Number)
        const before = zonedInstant(y, m, d - 1, 19, 0, z.tz) // the evening before, after the time
        const r = alignToPreference(before, p(z.tz))!
        expect(localDayKey(r, z.tz)).toBe(z.springDay)
        expect(localHhmm(r, z.tz)).toBe('18:30')
        expect(r.getUTCHours() + r.getUTCMinutes() / 60).toBeCloseTo((18.5 - z.summer + 24) % 24)
      })
      it('keeps the local time across the autumn DST change', () => {
        const [y, m, d] = z.fallDay.split('-').map(Number)
        const before = zonedInstant(y, m, d - 1, 19, 0, z.tz)
        const r = alignToPreference(before, p(z.tz))!
        expect(localDayKey(r, z.tz)).toBe(z.fallDay)
        expect(localHhmm(r, z.tz)).toBe('18:30')
        expect(r.getUTCHours() + r.getUTCMinutes() / 60).toBeCloseTo((18.5 - z.winter + 24) % 24)
      })
    })
  }

  it('a time that does not exist (spring forward) lands just after the gap', () => {
    // New York skips 02:00-03:00 on 2027-03-14.
    const r = alignToPreference(at('2027-03-14T05:00:00Z'), p('America/New_York', '02:30'))!
    expect(localDayKey(r, 'America/New_York')).toBe('2027-03-14')
    expect(localHhmm(r, 'America/New_York')).toBe('03:30')
  })
  it('a time that happens twice (fall back) uses the first', () => {
    // New York repeats 01:00-02:00 on 2027-11-07: the first 01:30 is EDT (05:30Z).
    const r = alignToPreference(at('2027-11-07T03:00:00Z'), p('America/New_York', '01:30'))!
    expect(r.toISOString()).toBe('2027-11-07T05:30:00.000Z')
  })
  it('no chosen days: null', () => {
    expect(alignToPreference(at('2027-01-13T12:00:00Z'), p('UTC', '18:30', []))).toBeNull()
  })
  it('an unknown timezone falls back to UTC', () => {
    expect(alignToPreference(at('2027-01-13T12:00:00Z'), p('Mars/Olympus'))!.toISOString()).toBe('2027-01-13T18:30:00.000Z')
  })
})

describe('scheduleAfter', () => {
  it('counts whole local days, then aligns, whatever the time of the open', () => {
    const tz = 'America/New_York'
    for (const hh of [0, 9, 18, 23]) {
      const open = zonedInstant(2027, 1, 13, hh, 45, tz)
      const r = scheduleAfter(open, 1, p(tz))!
      expect(localDayKey(r, tz)).toBe('2027-01-14')
      expect(localHhmm(r, tz)).toBe('18:30')
    }
  })
  it('spans a DST change by calendar days', () => {
    const tz = 'Europe/Berlin'
    const from = zonedInstant(2027, 3, 27, 18, 30, tz)
    const r = scheduleAfter(from, 2, p(tz))!
    expect(localDayKey(r, tz)).toBe('2027-03-29')
    expect(localHhmm(r, tz)).toBe('18:30')
    expect(startOfLocalDay(from, tz, 1).toISOString()).toBe('2027-03-27T23:00:00.000Z')
  })
  it('without preferences: plain days', () => {
    expect(scheduleAfter(at('2027-01-01T10:00:00Z'), 2, null)!.toISOString()).toBe('2027-01-03T10:00:00.000Z')
  })
})
