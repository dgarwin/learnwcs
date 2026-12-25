// WS-RANKS, the pure scoring on fixture data (Gate 2, "Ranks"): day credit,
// days28 and minutes28, and board order with ties sorted by name.
import { describe, expect, it } from 'vitest'
import { SEED, type DayDoc, type SpriteLook } from '@8bit/shared'
import { zonedInstant } from '../src/reminders/align.ts'
import {
  BOARD_SIZE, buildBoards, dayFromSessions, pickTz, sessionDay, startedAtRange, statsFrom, windowEnd, type BoardPerson,
} from '../src/ranks/credit.ts'

const NOW = new Date('2031-03-15T12:00:00.000Z')
const sprite: SpriteLook = SEED.users.u_maya.sprite
const day = (sec: number): DayDoc => dayFromSessions([{ seconds: sec }])!

// Fixture: day documents per person, as the trigger writes them.
const FIXTURE: Record<string, { name: string; scene: string; days: Record<string, DayDoc> }> = {
  u_ana: { name: 'Ana', scene: 'dc', days: { '2031-03-15': day(3000), '2031-03-14': day(60), '2031-03-13': day(59) } },
  u_dee: { name: 'Dee', scene: 'dc', days: { '2031-03-15': day(600), '2031-03-02': day(600) } },
  u_ben: { name: 'Ben', scene: 'dc', days: { '2031-03-10': day(600), '2031-03-01': day(600) } },
  // 2031-02-16 is the window's first day (27 days back); 02-15 is outside it.
  u_cal: { name: 'Cal', scene: 'dc', days: { '2031-02-16': day(1200), '2031-02-15': day(1200) } },
  u_zed: { name: 'Zed', scene: 'nyc', days: { '2031-03-15': day(1200) } },
  u_eve: { name: 'Eve', scene: 'dc', days: { '2031-01-01': day(1200) } },
}

const people = (): BoardPerson[] =>
  Object.entries(FIXTURE).map(([uid, f]) => ({
    uid,
    user: { handle: f.name.toLowerCase(), displayName: f.name, sprite, homeScene: f.scene },
    stats: statsFrom(f.days, NOW, 'UTC'),
  }))

describe('day credit', () => {
  it('sums a day’s sessions and caps the credit at 20 minutes', () => {
    expect(dayFromSessions([{ seconds: 600 }, { seconds: 900 }])).toEqual({ seconds: 1200, rawSeconds: 1500 })
    expect(dayFromSessions([{ seconds: 60 }])).toEqual({ seconds: 60, rawSeconds: 60 })
    expect(dayFromSessions([])).toBeNull()
    expect(dayFromSessions([{ seconds: 0 }])).toBeNull()
  })

  it('a session at 23:59 local counts on that local day, in three zones', () => {
    for (const tz of ['America/New_York', 'Asia/Tokyo', 'Pacific/Auckland']) {
      const at = zonedInstant(2031, 3, 14, 23, 59, tz).toISOString()
      expect(sessionDay({ startedAt: at, tz }), tz).toBe('2031-03-14')
      const [lo, hi] = startedAtRange('2031-03-14')
      expect(at >= lo && at < hi).toBe(true)
    }
  })

  it('uses the fallback zone when the session’s zone is unknown, else UTC', () => {
    const at = '2031-03-14T23:30:00.000Z'
    expect(sessionDay({ startedAt: at, tz: 'Not/AZone' }, 'Asia/Tokyo')).toBe('2031-03-15')
    expect(sessionDay({ startedAt: at, tz: 'Not/AZone' })).toBe('2031-03-14')
    expect(pickTz('Nope', null, 'Europe/Berlin')).toBe('Europe/Berlin')
  })

  it('an offset in startedAt still falls inside the day’s query range', () => {
    // 23:59 on the 14th in Auckland written with its own offset, and with UTC−12's.
    const [lo, hi] = startedAtRange('2031-03-14')
    for (const at of ['2031-03-14T23:59:00+13:00', '2031-03-13T22:59:00-12:00', '2031-03-15T10:59:00+14:00']) {
      expect(at >= lo && at < hi, at).toBe(true)
    }
  })
})

describe('the 28-day window', () => {
  it('gives exactly the expected days28 and minutes28 on the fixture', () => {
    const got = Object.fromEntries(people().map((p) => [p.uid, [p.stats.days28, p.stats.minutes28]]))
    expect(got).toEqual({
      u_ana: [3, 22], // 20 + 1 + 0:59 min; the 59-second day counts too
      u_dee: [2, 20],
      u_ben: [2, 20],
      u_cal: [1, 20],
      u_zed: [1, 20],
      u_eve: [0, 0],
    })
  })

  it('ends on a later day the person already trained on (a zone ahead of the one we know)', () => {
    // 12:00 UTC on the 15th is already the 16th in Kiritimati (UTC+14).
    expect(windowEnd(NOW, 'UTC', ['2031-03-16'])).toBe('2031-03-16')
    expect(windowEnd(NOW, 'UTC', ['2031-03-17'])).toBe('2031-03-15')
    const s = statsFrom({ '2031-03-16': day(300) }, NOW, 'UTC')
    expect([s.days28, s.minutes28]).toEqual([1, 5])
  })
})

describe('boards', () => {
  it('orders days practiced, then name; one board per scene; nobody with zero', () => {
    const boards = buildBoards(people(), NOW)
    expect(boards.map((b) => b.scope)).toEqual(['global', 'scene:dc', 'scene:nyc'])
    const names = (scope: string) => boards.find((b) => b.scope === scope)!.rows.map((r) => r.displayName)
    expect(names('global')).toEqual(['Ana', 'Ben', 'Dee', 'Cal', 'Zed'])
    expect(names('scene:dc')).toEqual(['Ana', 'Ben', 'Dee', 'Cal'])
    expect(names('scene:nyc')).toEqual(['Zed'])
    expect(boards[0].rows[0]).toEqual({ uid: 'u_ana', handle: 'ana', displayName: 'Ana', sprite, days28: 3, minutes28: 22 })
    expect(boards.every((b) => b.updatedAt === NOW.toISOString())).toBe(true)
  })

  it('a Local board for everyone who set a location: who trained within 100 miles, them too', () => {
    // Ana and Ben in DC, Dee in Baltimore (about 60 km), Zed in New York (about 330 km); Eve never trained.
    const cells = new Map([['u_ana', 'dqcj'], ['u_ben', 'dqcj'], ['u_dee', 'dqcx'], ['u_zed', 'dr5r'], ['u_eve', 'dqcj']])
    const boards = buildBoards(people(), NOW, cells)
    const names = (scope: string) => boards.find((b) => b.scope === scope)!.rows.map((r) => r.displayName)
    expect(names('local-u_ana')).toEqual(['Ana', 'Ben', 'Dee'])
    expect(names('local-u_dee')).toEqual(['Ana', 'Ben', 'Dee'])
    expect(names('local-u_zed')).toEqual(['Zed'])
    // Eve hasn't trained: she sees who's near her, and isn't on anyone's board.
    expect(names('local-u_eve')).toEqual(['Ana', 'Ben', 'Dee'])
    // Cal set no location: no Local board, and on no one else's.
    expect(boards.some((b) => b.scope === 'local-u_cal')).toBe(false)
    expect(names('local-u_ana')).not.toContain('Cal')
  })

  it('keeps the top 100 and skips people whose profile is unreadable', () => {
    const many: BoardPerson[] = Array.from({ length: 130 }, (_, i) => ({
      uid: `u_${i}`, user: { handle: `p_${String(i).padStart(3, '0')}`, displayName: `P${String(i).padStart(3, '0')}`, sprite, homeScene: 'dc' },
      stats: { days28: 1 + (i % 28), minutes28: 30 },
    }))
    many.push({ uid: 'u_bad', user: { handle: 'NOT VALID', displayName: 'Bad', sprite, homeScene: 'dc' }, stats: { days28: 28, minutes28: 999 } })
    const [global] = buildBoards(many, NOW)
    expect(global.rows).toHaveLength(BOARD_SIZE)
    expect(global.rows.some((r) => r.uid === 'u_bad')).toBe(false)
    expect(global.rows[0].days28).toBe(28)
    // Ties at 28 days and 30 minutes go A to Z.
    expect(global.rows.slice(0, 4).map((r) => r.displayName)).toEqual(['P027', 'P055', 'P083', 'P111'])
  })
})
