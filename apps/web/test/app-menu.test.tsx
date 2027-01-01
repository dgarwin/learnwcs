import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('the W menu', () => {
  it('is at the top left of a page and goes to the tabs and Settings', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/library')
    const btn = await screen.findByTestId('app-menu')
    expect(btn.closest('.screen-head')?.firstElementChild?.contains(btn)).toBe(true)
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    await user.click(btn)
    const list = screen.getByTestId('app-menu-list')
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['Practice', 'Library', 'History', 'Discover', 'Friends', 'Settings'])
    // Practice is always the big yellow one; the page you're on is marked on its own.
    expect(within(list).getByRole('link', { name: 'Practice' }).className).toContain('app-menu-practice')
    expect(within(list).getByRole('link', { name: 'Library' }).getAttribute('aria-current')).toBe('page')
    expect(within(list).getAllByRole('link').filter((a) => a.className.includes('app-menu-practice'))).toHaveLength(1)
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

  it('is a full-screen panel that the close button shuts', async () => {
    const user = userEvent.setup()
    renderApp('/train')
    await user.click(await screen.findByTestId('app-menu'))
    const panel = screen.getByRole('dialog', { name: 'Menu' })
    expect(panel.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(within(panel).getByRole('button', { name: 'Close menu' }))
    await user.click(within(panel).getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('app-menu'))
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
