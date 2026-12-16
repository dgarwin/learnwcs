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
    await waitFor(() => expect(within(card).getByText(/^I trained \d+ days? in the last 4 weeks$/)).toBeTruthy())
    expect(screen.getByTestId('share-tab-me').getAttribute('aria-pressed')).toBe('true')
    expect(within(screen.getByTestId('share-me-stats')).getByText('min this week')).toBeTruthy()
  })

  it('says day for one day', () => {
    expect(ME_HEADLINE({ days28: 1 })).toBe('I trained 1 day in the last 4 weeks')
    expect(ME_HEADLINE({ days28: 3 })).toBe('I trained 3 days in the last 4 weeks')
  })
})
