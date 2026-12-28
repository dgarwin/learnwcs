import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('the W menu', () => {
  it('is at the top left of a page and goes to Train, Discover, Friends and Settings', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/library')
    const btn = await screen.findByTestId('app-menu')
    expect(btn.closest('.screen-head')?.firstElementChild?.contains(btn)).toBe(true)
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    await user.click(btn)
    const list = screen.getByTestId('app-menu-list')
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['Train', 'Discover', 'Friends', 'Settings'])
    await user.click(within(list).getByRole('link', { name: 'Discover' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/discover'))
    expect(screen.queryByTestId('app-menu-list')).toBeNull()
  })

  it('closes with Escape', async () => {
    const user = userEvent.setup()
    renderApp('/train')
    await user.click(await screen.findByTestId('app-menu'))
    expect(screen.getByTestId('app-menu-list')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('app-menu-list')).toBeNull()
  })

  it('logs out a saved account', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByTestId('app-menu'))
    await user.click(await screen.findByTestId('app-menu-log-out'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await screen.findByTestId('screen-welcome')
  })

  it('is not on the welcome page, where the W is just a picture', async () => {
    renderApp('/', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-welcome')
    expect(screen.queryByTestId('app-menu')).toBeNull()
    expect(document.querySelector('.brand-mark')).toBeTruthy()
  })
})
