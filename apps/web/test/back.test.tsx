// Back returns to the page you came from; with no such page it goes to the
// screen's own fallback. Practice shows only what you can practice.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'

describe('Back', () => {
  it('Library is a tab: no Back, and the tab bar goes back to Train', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    const tabs = await screen.findByTestId('tabbar')
    await user.click(within(tabs).getByRole('link', { name: 'Library' }))
    await screen.findByRole('heading', { level: 1, name: 'Library' })
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull()
    await user.click(within(tabs).getByRole('link', { name: 'Practice' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
  })

  it('goes back to wherever you came from, not a fixed page', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/settings')
    await user.click(await screen.findByRole('link', { name: /Privacy/ }))
    await screen.findByTestId('screen-privacy')
    await user.click(screen.getAllByRole('link', { name: 'Back' })[0])
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  })

  it('opened directly, goes to the fallback in place', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train/practice')
    await screen.findByRole('heading', { level: 1, name: 'Saved practice' })
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
  })
})

describe('Practice', () => {
  it('shows drills, videos and collections, never notes or songs', async () => {
    renderApp('/train/practice')
    const list = await screen.findByTestId('practice-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0))
    expect(within(list).queryByText(/^Note/)).toBeNull()
    expect(within(list).queryByText(/^(Song|Playlist)/)).toBeNull()
    expect(within(list).queryByText('What I want to work on')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Notes' })).toBeNull()
  })
})
