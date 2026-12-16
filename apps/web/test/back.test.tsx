// Back returns to the page you came from; with no such page it goes to the
// screen's own fallback. À la carte shows only what you can practice.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'

describe('Back', () => {
  it('goes back to Train from À la carte', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByTestId('way-carte'))
    await screen.findByRole('heading', { level: 1, name: 'À la carte' })
    await user.click(screen.getByRole('link', { name: 'Back' }))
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
    const { router } = renderApp('/library?for=train')
    await screen.findByRole('heading', { level: 1, name: 'À la carte' })
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
  })
})

describe('À la carte', () => {
  it('shows drills, videos and circuits, never notes or songs', async () => {
    renderApp('/library?for=train')
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0))
    expect(within(list).queryByText(/^Note/)).toBeNull()
    expect(within(list).queryByText(/^(Song|Playlist)/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Notes' })).toBeNull()
  })
})
