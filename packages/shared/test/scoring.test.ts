import { describe, expect, it } from 'vitest'
import { scoring } from '../src/index.ts'

describe('day credit', () => {
  it('any practice counts that day ("every minute does"), nothing does not', () => {
    expect(scoring.dayCounts(scoring.creditDay(undefined, 8))).toBe(true)
    expect(scoring.dayCounts(scoring.creditDay(undefined, 60))).toBe(true)
    expect(scoring.dayCounts(scoring.creditDay(undefined, 0))).toBe(false)
    expect(scoring.dayCounts(undefined)).toBe(false)
  })
  it('a day caps at 20 minutes', () => {
    const d = scoring.creditDay(scoring.creditDay(undefined, 900), 900)
    expect(d.seconds).toBe(1200)
    expect(d.rawSeconds).toBe(1800)
  })
  it('23:59 local counts on that local day in three timezones', () => {
    expect(scoring.localDay('2026-12-15T04:59:00Z', 'America/New_York')).toBe('2026-12-14')
    expect(scoring.localDay('2026-12-15T07:59:00Z', 'America/Los_Angeles')).toBe('2026-12-14')
    expect(scoring.localDay('2026-12-14T14:59:00Z', 'Asia/Tokyo')).toBe('2026-12-14')
    expect(scoring.localDay('2026-12-14T15:00:00Z', 'Asia/Tokyo')).toBe('2026-12-15')
  })
})

describe('stats28', () => {
  it('counts the 28 days ending today, inclusive', () => {
    const days = {
      '2026-12-14': scoring.creditDay(undefined, 600),
      '2026-11-17': scoring.creditDay(undefined, 600), // 27 days ago: in
      '2026-11-16': scoring.creditDay(undefined, 600), // 28 days ago: out
      '2026-12-01': scoring.creditDay(undefined, 30), // short, but it still counts as a day
    }
    expect(scoring.stats28(days, '2026-12-14')).toEqual({ days28: 3, minutes28: 21 })
  })
  it('sums credited seconds, not rawSeconds, into minutes28 (as the DayDoc comment says)', () => {
    // An hour practised in one day credits 20 minutes: minutes28 is 20, not 60.
    const days = { '2026-12-14': scoring.creditDay(undefined, 3600) }
    expect(days['2026-12-14']).toEqual({ seconds: 1200, rawSeconds: 3600 })
    expect(scoring.stats28(days, '2026-12-14').minutes28).toBe(20)
  })
})

describe('board order', () => {
  it('days practiced, then name: minutes never count', () => {
    const rows = [
      { displayName: 'Zed', days28: 5, minutes28: 100 },
      { displayName: 'Amy', days28: 5, minutes28: 100 },
      { displayName: 'Bo', days28: 5, minutes28: 200 },
      { displayName: 'Cy', days28: 9, minutes28: 10 },
    ]
    expect(scoring.sortBoard(rows).map((r) => r.displayName)).toEqual(['Cy', 'Amy', 'Bo', 'Zed'])
  })
})
