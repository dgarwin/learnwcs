// The practice log: every session, a month at a time, from Practice breakdown on Ranks Me.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { logDays, shiftMonth } from '../src/features/ranks/logDays.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('logDays', () => {
  const s = (id: string, startedAt: string, seconds: number, note?: string) =>
    ({ id, startedAt, seconds, kind: 'log' as const, items: [], tz: 'America/New_York', ...(note ? { note } : {}) })

  it('groups by local day, newest first, rounding minutes up once per day', () => {
    const days = logDays([
      s('a', '2026-12-15T02:00:00.000Z', 90, 'Anchors'), // Dec 14 in New York
      s('b', '2026-12-14T18:00:00.000Z', 30, 'Sugar push'),
      s('c', '2026-12-16T18:00:00.000Z', 61),
      s('d', '2026-11-30T18:00:00.000Z', 600),
    ], '2026-12', (x) => x.note ?? 'Logged practice')
    expect(days.map((d) => [d.day, d.minutes, d.rows.map((r) => r.title)])).toEqual([
      ['2026-12-16', 2, ['Logged practice']],
      ['2026-12-14', 2, ['Anchors', 'Sugar push']],
    ])
  })

  it('moves months across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

describe('practice log screen', () => {
  it('Ranks Me lists your latest practice at the bottom; See all practice opens the log', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    await client.logSession({ startedAt: new Date().toISOString(), seconds: 300, kind: 'log', items: [], tz: Intl.DateTimeFormat().resolvedOptions().timeZone, note: 'Whips in the kitchen' })
    const { router } = renderApp('/ranks', client)
    const recent = await screen.findByTestId('recent-practice')
    expect(await within(recent).findByText('Whips in the kitchen')).toBeTruthy()
    // No Log square up top any more.
    expect(screen.queryByRole('link', { name: 'Practice log' })).toBeNull()
    await user.click(within(recent).getByRole('link', { name: 'See all practice' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ranks/log'))
    const log = await screen.findByTestId('practice-log')
    expect(await within(log).findByText('Whips in the kitchen')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Newer month' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
