// WS-RANKS (S22–S24): the friends board holds only you and your friends, the
// DC board only homeScene: dc people, the Me calendar and weekly minutes, and
// sharing a board (the picture, else the link copied).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, scoring, type BoardRow, type DayDoc } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { calendar, dayLabel, podiumOrder, sceneLabel, scopeOf, splitBoard, tabOf, weekdayOf } from '../src/features/ranks/progress.ts'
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
    // The old city board's links open Local.
    expect(tabOf('scene')).toBe('local')
    expect(tabOf('local')).toBe('local')
    expect(scopeOf('local')).toBe('local')
    expect(scopeOf('friends')).toBe('friends')
  })

  it('lays out four Monday-to-Sunday weeks ending this week, shaded by drills done', () => {
    const days: Record<string, DayDoc> = {
      '2026-12-14': { seconds: 420, rawSeconds: 420 }, // Monday, today
      '2026-12-13': { seconds: 1200, rawSeconds: 1500 },
      '2026-12-12': { seconds: 180, rawSeconds: 180 },
      '2026-12-11': { seconds: 59, rawSeconds: 59 },
      '2026-11-23': { seconds: 600, rawSeconds: 600 }, // the first Monday shown
      '2026-11-22': { seconds: 600, rawSeconds: 600 }, // before the calendar
    }
    expect(weekdayOf('2026-12-14')).toBe(0)
    const drills = { '2026-12-13': 4, '2026-12-12': 1, '2026-12-14': 2 }
    const weeks = calendar(days, '2026-12-14', 4, drills)
    expect(weeks.map((w) => w.start)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'])
    expect(weeks.map((w) => w.minutes)).toEqual([10, 0, 24, 7])
    expect(weeks.map((w) => w.trained)).toEqual([1, 0, 3, 1])
    expect(weeks.map((w) => w.drills)).toEqual([0, 0, 5, 2])
    const flat = weeks.flatMap((w) => w.days)
    expect(flat).toHaveLength(28)
    const shade = (d: string) => flat.find((x) => x.day === d)!.shade
    expect([shade('2026-12-13'), shade('2026-12-12'), shade('2026-12-11'), shade('2026-12-10'), shade('2026-12-15')])
      .toEqual(['more', 'some', 'some', 'rest', 'ahead']) // 3+ drills is more; logged practice with no drills is a day too
    expect(flat.find((x) => x.isToday)!.day).toBe('2026-12-14')
    expect(dayLabel(flat.find((x) => x.day === '2026-12-13')!)).toBe('Sunday, December 13: 4 drills')
    expect(dayLabel(flat.find((x) => x.day === '2026-12-10')!)).toBe('Thursday, December 10: rest day')
  })
})

describe('screens', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(SEED.now))
  })
  afterEach(() => vi.useRealTimers())

  it('S22 shows the friends podium and the rest, me as "You", no one called last', async () => {
    renderApp('/leaderboards')
    const board = await screen.findByTestId('board-friends')
    const podium = await within(board).findByTestId('podium')
    expect(within(podium).getAllByRole('listitem')).toHaveLength(3)
    // All three boards on one screen, each with its heading; no tabs.
    for (const name of ['Friends', 'Local', 'Global']) expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Boards' })).toBeNull()
    expect(board.textContent).toContain('You')
    expect(document.body.textContent).not.toMatch(/you’?'?re last|streak|missed/i)
  })

  it('S22 Local: everyone within 100 miles who trained (Baltimore yes; Philadelphia and New York no)', async () => {
    renderApp('/leaderboards/local')
    const board = await screen.findByTestId('board-local')
    await waitFor(() => expect(board.getAttribute('data-scope')).toBe('local-u_me'))
    await waitFor(() => expect(board.textContent).toContain('Jun'))
    expect(board.textContent).not.toContain('Omar')
    expect(board.textContent).not.toContain('Lena')
    expect(board.textContent).not.toContain('Theo')
  })

  it('S22 Local without a location asks you to set one', async () => {
    const client = createFakeClient()
    delete client.db.locations.u_me
    renderApp('/leaderboards', client)
    const set = await screen.findByTestId('board-local-set')
    expect(set.getAttribute('href')).toBe('/settings/location')
  })

  it('History has one Leaderboards button; old board links land on the leaderboards', async () => {
    const user = userEvent.setup()
    renderApp('/ranks')
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('History')
    await user.click(await screen.findByTestId('open-leaderboards'))
    expect(await screen.findByTestId('board-global')).toBeTruthy()
  })

  it('an old ?board= link opens the leaderboards', async () => {
    renderApp('/ranks?board=global')
    expect(await screen.findByTestId('board-global')).toBeTruthy()
  })

  it('S23 shows what you practiced, the leaderboards and recent practice; no counts, no minutes', async () => {
    renderApp('/ranks')
    expect(await screen.findByTestId('trained')).toBeTruthy()
    expect(screen.queryByTestId('my-stats')).toBeNull()
    expect(screen.queryByText('days this month')).toBeNull()
    expect(screen.queryByTestId('weeks')).toBeNull()
    expect(screen.queryByText('Minutes each week')).toBeNull()
    expect(screen.getByTestId('recent-practice')).toBeTruthy()
    expect(screen.getByTestId("screen-ranks-me").textContent).not.toMatch(/\bmin\b/)
    expect(document.body.textContent).not.toMatch(/moves|streak|learned/i)
  })

  it('a session of several drills lists each under it, with how it felt in that session', async () => {
    const client = createFakeClient()
    const startedAt = new Date(Date.now() - 600_000).toISOString()
    await client.logSession({ startedAt, seconds: 600, kind: 'log', items: ['it_rio_anchor', 'it_maya_stretch'], tz: 'UTC' })
    const s = (await client.mySessions()).find((x) => x.startedAt === startedAt)!
    const [a, b] = [...new Set(s.items)]
    await client.assess(a, 'easy', s.startedAt)
    if (b) await client.assess(b, 'hard', s.startedAt)
    // A rating from another session doesn't count for this one.
    await client.assess(a, 'hard', new Date(Date.parse(s.startedAt) + 3_600_000).toISOString())
    renderApp('/ranks', client)
    const drills = await screen.findByTestId(`recent-${s.id}-drills-0`)
    await waitFor(() => expect([...drills.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Anchor triple, 8 countsEasy', expect.stringMatching(/Hard$/)]))
    // Each drill opens its page, with your history and notes.
    const link = screen.getByTestId(`recent-${s.id}-link-it_rio_anchor`)
    expect(link.getAttribute('href')).toBe('/c/it_rio_anchor')
    await userEvent.setup().click(link)
    expect(await screen.findByTestId('history-mine')).toBeTruthy()
  })

  it('a collection: named, no difficulty of its own, the drills you did of it underneath', async () => {
    const client = createFakeClient()
    const startedAt = new Date(Date.now() - 600_000).toISOString()
    await client.logSession({ startedAt, seconds: 300, kind: 'circuit', items: ['it_wren_walk', 'it_rio_sugar'], circuits: ['ci_rio_warmup'], tz: 'UTC' })
    // Saved before sessions named their collection: worked out from the drills.
    const old = new Date(Date.now() - 900_000).toISOString()
    await client.logSession({ startedAt: old, seconds: 300, kind: 'circuit', items: ['it_wren_walk', 'it_rio_anchor'], tz: 'UTC' })
    const all = await client.mySessions()
    const now = all.find((x) => x.startedAt === startedAt)!
    const before = all.find((x) => x.startedAt === old)!
    await client.assess('it_rio_sugar', 'hard', startedAt)
    renderApp('/ranks', client)
    const row = await screen.findByTestId(`recent-${now.id}`)
    await waitFor(() => expect(row.querySelector('.rk-log-title')?.textContent).toBe('Ten-minute warm-up'))
    expect(row.textContent).toContain('2 drills')
    expect(screen.queryByTestId(`recent-${now.id}-feel`)).toBeNull()
    const drills = screen.getByTestId(`recent-${now.id}-drills-0`)
    expect([...drills.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Walk-walk on the lineNot rated', 'Sugar push stretchHard'])
    const prev = screen.getByTestId(`recent-${before.id}`)
    expect(prev.querySelector('.rk-log-title')?.textContent).toBe('Ten-minute warm-up')
  })

  it('every log shows its drills’ Discover tags, and only those', async () => {
    const client = createFakeClient()
    const startedAt = new Date(Date.now() - 600_000).toISOString()
    // Tagged #lead and #locomotion: only #locomotion is a Discover tag.
    await client.logSession({ startedAt, seconds: 120, kind: 'item', items: ['it_rio_lead'], tz: 'UTC' })
    const s = (await client.mySessions()).find((x) => x.startedAt === startedAt)!
    renderApp('/ranks', client)
    const tags = await screen.findByTestId(`recent-${s.id}-tags`)
    expect(tags.getAttribute('aria-label')).toBe('Discover tags')
    expect(tags.textContent).toBe('#locomotion')
  })
})

describe('what you trained', () => {
  it('one bar per special tag, split by how each drill felt in that session; Other for the rest; older than 4 weeks left out', async () => {
    const client = createFakeClient()
    const now = new Date(Date.now() - 600_000).toISOString()
    // it_rio_anchor is #style (seed), it_maya_stretch #frame; it_rio_sugar has no special tag.
    await client.logSession({ startedAt: now, seconds: 600, kind: 'log', items: ['it_rio_anchor', 'it_maya_stretch', 'it_rio_sugar'], tz: 'UTC' })
    await client.assess('it_rio_anchor', 'hard', now)
    await client.assess('it_maya_stretch', 'easy', now)
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString()
    await client.logSession({ startedAt: old, seconds: 600, kind: 'log', items: ['it_rio_anchor'], tz: 'UTC' })
    renderApp('/ranks', client)
    const chart = await screen.findByTestId('trained')
    expect(screen.queryByTestId('calendar')).toBeNull()
    expect(within(chart).getByText('What you practiced')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('trained-style').getAttribute('aria-label')).toMatch(/^#style: \d+ drills?, /))
    const style = screen.getByTestId('trained-style')
    expect(style.getAttribute('aria-label')).toContain('1 hard')
    expect(screen.getByTestId('trained-frame').getAttribute('aria-label')).toContain('1 easy')
    expect(screen.getByTestId('trained-other').getAttribute('aria-label')).toContain('not rated')
    // All five special tags, in order, then Other.
    expect([...chart.querySelectorAll('li[data-testid^="trained-"]')].map((li) => li.getAttribute('data-testid'))).toEqual(
      ['trained-frame', 'trained-locomotion', 'trained-timing', 'trained-musicality', 'trained-style', 'trained-other'])
    expect(screen.getByTestId('trained-locomotion').getAttribute('aria-label')).toBe('#locomotion: 0 drills')
  })
})
