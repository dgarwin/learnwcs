// Share your board, "Me": your own days and minutes, reached from Train's Share.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'
import { ME_HEADLINE } from '../src/features/ranks/meCard.ts'

describe('Share my practice', () => {
  it('opens on Me from Train, with my days and minutes', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByRole('link', { name: /Share/ }))
    await waitFor(() => expect(router.state.location.search).toBe('?board=me'))
    const card = await screen.findByTestId('share-card-me')
    await waitFor(() => expect(within(card).getByText(/^I trained \d+ days? this month$/)).toBeTruthy())
    expect(screen.getByTestId('share-tab-me').getAttribute('aria-pressed')).toBe('true')
    expect(within(screen.getByTestId('share-me-stats')).getByText('min this week')).toBeTruthy()
  })

  it('says day for one day', () => {
    expect(ME_HEADLINE({ days: 1 })).toBe('I trained 1 day this month')
    expect(ME_HEADLINE({ days: 3 })).toBe('I trained 3 days this month')
  })
})

describe('this month', () => {
  it('counts days with practice and minutes in this calendar month only, up to today', async () => {
    const { monthStats } = await import('../src/features/ranks/progress.ts')
    const d = (seconds: number) => ({ seconds, rawSeconds: seconds })
    expect(monthStats({ '2026-11-30': d(600), '2026-12-01': d(61), '2026-12-02': d(0), '2026-12-14': d(120), '2026-12-15': d(300) }, '2026-12-14')).toEqual({ days: 2, minutes: 4 })
  })
})
