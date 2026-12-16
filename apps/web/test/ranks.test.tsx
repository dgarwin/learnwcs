import { monthStats, today as progressToday } from '../src/features/ranks/progress.ts'
// WS-RANKS (S22–S24): the friends board holds only you and your friends, the
// DC board only homeScene: dc people, the Me calendar and weekly minutes, and
// sharing a board (the picture, else the link copied).
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, scoring, type BoardRow, type DayDoc } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { calendar, dayLabel, podiumOrder, sceneLabel, scopeOf, splitBoard, tabOf, weekdayOf } from '../src/features/ranks/progress.ts'
import { shareBoardLink, shareBoardPicture } from '../src/features/ranks/share.ts'
import { renderApp } from './render.tsx'

const row = (uid: string, name: string, days28: number, minutes28: number): BoardRow =>
  ({ uid, handle: uid.replace(/^u_/, ''), displayName: name, sprite: SEED.users.u_maya.sprite, days28, minutes28 })

describe('boards on the fake client', () => {
  it('the friends board holds only me and my friends, in board order', async () => {
    const c = createFakeClient()
    const board = await c.leaderboard('friends')
    const friends = new Set((await c.friends()).map((f) => f.id))
    expect(board.rows.length).toBe(friends.size + 1)
    for (const r of board.rows) expect(r.uid === c.uid || friends.has(r.uid), r.uid).toBe(true)
    // Sam and Omar are in the world but not my friends.
    expect(board.rows.some((r) => r.uid === 'u_sam' || r.uid === 'u_omar')).toBe(false)
    expect(board.rows).toEqual(scoring.sortBoard(board.rows))
  })

  it('a friend with zero stats is on the friends board, ready for "warming up"', async () => {
    const c = createFakeClient()
    c.db.stats.u_theo = { days28: 0, minutes28: 0, updatedAt: SEED.now }
    const board = await c.leaderboard('friends')
    expect(board.rows.at(-1)).toMatchObject({ uid: 'u_theo', days28: 0, minutes28: 0 })
    expect(splitBoard(board.rows).warming.map((r) => r.uid)).toEqual(['u_theo'])
  })

  it('the DC board holds only homeScene: dc people', async () => {
    const c = createFakeClient()
    const board = await c.leaderboard('scene:dc')
    expect(board.rows.length).toBeGreaterThan(0)
    for (const r of board.rows) expect(c.db.users[r.uid as keyof typeof c.db.users].homeScene).toBe('dc')
    expect(board.rows.some((r) => r.uid === 'u_omar')).toBe(false) // Omar's home is nyc
  })
})

describe('progress helpers', () => {
  it('splits a board: numbered places for people who trained, "warming up" for the rest', () => {
    const s = splitBoard([row('u_c', 'Cy', 0, 0), row('u_b', 'Bo', 3, 40), row('u_a', 'Al', 3, 40), row('u_d', 'Di', 5, 10)])
    expect(s.ranked.map((r) => [r.displayName, r.place])).toEqual([['Di', 1], ['Al', 2], ['Bo', 3]])
    expect(s.warming.map((r) => r.displayName)).toEqual(['Cy'])
    expect(podiumOrder(s.ranked).map((p) => p.place)).toEqual([2, 1, 3])
    expect(podiumOrder(s.ranked.slice(0, 1)).map((p) => p.place)).toEqual([1])
  })

  it('names tabs and scopes', () => {
    expect(sceneLabel('dc')).toBe('DC')
    expect(sceneLabel('bay-area')).toBe('Bay Area')
    expect(tabOf('global')).toBe('global')
    expect(tabOf('nope')).toBe('friends')
    expect(scopeOf('scene', 'nyc')).toBe('scene:nyc')
    expect(scopeOf('friends', 'dc')).toBe('friends')
  })

  it('lays out four Monday-to-Sunday weeks ending this week, with minutes per week', () => {
    const days: Record<string, DayDoc> = {
      '2026-12-14': { seconds: 420, rawSeconds: 420 }, // Monday, today
      '2026-12-13': { seconds: 1200, rawSeconds: 1500 },
      '2026-12-12': { seconds: 180, rawSeconds: 180 },
      '2026-12-11': { seconds: 59, rawSeconds: 59 },
      '2026-11-23': { seconds: 600, rawSeconds: 600 }, // the first Monday shown
      '2026-11-22': { seconds: 600, rawSeconds: 600 }, // before the calendar
    }
    expect(weekdayOf('2026-12-14')).toBe(0)
    const weeks = calendar(days, '2026-12-14')
    expect(weeks.map((w) => w.start)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'])
    expect(weeks.map((w) => w.minutes)).toEqual([10, 0, 24, 7])
    expect(weeks.map((w) => w.trained)).toEqual([1, 0, 3, 1])
    const flat = weeks.flatMap((w) => w.days)
    expect(flat).toHaveLength(28)
    const shade = (d: string) => flat.find((x) => x.day === d)!.shade
    expect([shade('2026-12-13'), shade('2026-12-12'), shade('2026-12-11'), shade('2026-12-10'), shade('2026-12-15')])
      .toEqual(['more', 'some', 'some', 'rest', 'ahead']) // 59 seconds is a day too
    expect(flat.find((x) => x.isToday)!.day).toBe('2026-12-14')
    expect(dayLabel(flat.find((x) => x.day === '2026-12-13')!)).toBe('Sunday, December 13: 20 minutes')
    expect(dayLabel(flat.find((x) => x.day === '2026-12-10')!)).toBe('Thursday, December 10: rest day')
  })
})

describe('sharing a board', () => {
  const file = new File([new Uint8Array([137, 80, 78, 71])], 'b.png', { type: 'image/png' })
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(file, { status: 200 })))
  })
  afterEach(() => vi.unstubAllGlobals())
  const target = { scope: 'friends' as const, uid: `u_${Math.random().toString(36).slice(2)}`, handle: 'dani' }

  it('opens the share sheet with the picture and the link', async () => {
    const share = vi.fn(async () => {})
    const out = await shareBoardPicture(target, { share, canShare: () => true, copy: vi.fn() })
    expect(out).toBe('shared')
    const data = (share.mock.calls[0] as unknown as [ShareData])[0]
    expect(data.files?.[0].type).toBe('image/png')
    expect(data.url).toBe('https://8bitwcs.com/u/dani')
  })

  it('copies the link where files can’t be shared, or sharing fails', async () => {
    const copy = vi.fn(async () => {})
    expect(await shareBoardPicture(target, { share: vi.fn(), canShare: () => false, copy })).toBe('copied')
    expect(copy).toHaveBeenCalledWith('https://8bitwcs.com/u/dani')
    const fails = vi.fn(async () => { throw new DOMException('no', 'NotAllowedError') })
    expect(await shareBoardPicture(target, { share: fails, canShare: () => true, copy })).toBe('copied')
    expect(await shareBoardPicture(target, {})).toBe('failed')
  })

  it('a cancelled sheet copies nothing', async () => {
    const copy = vi.fn(async () => {})
    const abort = vi.fn(async () => { throw new DOMException('cancel', 'AbortError') })
    expect(await shareBoardPicture(target, { share: abort, canShare: () => true, copy })).toBe('cancelled')
    expect(await shareBoardLink(target, { share: abort, copy })).toBe('cancelled')
    expect(copy).not.toHaveBeenCalled()
    expect(await shareBoardLink(target, { copy })).toBe('copied')
  })
})

describe('screens', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(SEED.now))
  })
  afterEach(() => vi.useRealTimers())

  it('S22 shows the friends podium and the rest, me as "You", no one called last', async () => {
    renderApp('/ranks?board=friends')
    const board = await screen.findByTestId('board')
    const podium = within(board).getByTestId('podium')
    expect(within(podium).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Friends' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'DC' })).toBeTruthy()
    expect(board.textContent).toContain('You')
    expect(document.body.textContent).not.toMatch(/you’?'?re last|streak|missed/i)
  })

  it('S22 DC tab lists only dc people', async () => {
    renderApp('/ranks?board=scene')
    const board = await screen.findByTestId('board')
    expect(board.getAttribute('data-scope')).toBe('scene:dc')
    expect(board.textContent).not.toContain('Omar')
  })

  it('S23 shows days, minutes, the calendar and weekly minutes only', async () => {
    renderApp('/ranks')
    const stats = await screen.findByTestId('my-stats')
    const today = progressToday(new Date())
    const mine = Object.fromEntries(Object.entries(SEED.days).filter(([k]) => k.startsWith('u_me/')).map(([k, d]) => [k.slice(5), d]))
    const month = monthStats(mine, today)
    expect(within(stats).getByTestId('stat-days').textContent).toBe(String(month.days))
    expect(within(stats).getByTestId('stat-minutes').textContent).toBe(String(month.minutes))
    expect(within(stats).getByText('days this month')).toBeTruthy()
    expect(screen.getByTestId('calendar').querySelectorAll('li')).toHaveLength(28)
    expect(screen.getByTestId('weeks').querySelectorAll('li')).toHaveLength(4)
    expect(document.body.textContent).not.toMatch(/moves|streak|learned/i)
  })
})
