// Signed out: a front door with "Make my dancer" and "Log in", and no tab bar.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('welcome (signed out)', () => {
  it('shows the landing with both ways in and hides the tab bar', async () => {
    renderApp('/', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-welcome')
    expect(screen.getByRole('link', { name: 'Make my dancer' }).getAttribute('href')).toBe('/start')
    expect(screen.getAllByRole('link', { name: /Log in/ }).every((a) => a.getAttribute('href') === '/login')).toBe(true)
    expect(screen.queryByTestId('tabbar')).toBeNull()
  })

  it('sends signed-out visitors from member-only tabs to the landing page', async () => {
    for (const path of ['/train', '/map', '/ranks', '/library']) {
      const { router, unmount } = renderApp(path, createFakeClient({ newUser: true }))
      await screen.findByTestId('screen-welcome')
      expect(router.state.location.pathname).toBe('/')
      expect(screen.queryByTestId('tabbar')).toBeNull()
      unmount()
    }
  })

  it('keeps shared studio links open to signed-out visitors', async () => {
    renderApp('/s/u_maya', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-studio')
    expect(screen.queryByTestId('tabbar')).toBeNull()
  })

  it('opens the log-in screen, and offers a dancer when the account has none', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/', createFakeClient({ newUser: true }))
    await user.click(await screen.findByRole('link', { name: 'I already have a dancer · Log in' }))
    await screen.findByTestId('screen-login')
    expect(router.state.location.pathname).toBe('/login')
    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('login-no-dancer')
  })

  it('sends a returning dancer to their map after logging in', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('screen-map')
    expect(router.state.location.pathname).toBe('/map')
    expect(screen.getByTestId('tabbar')).toBeTruthy()
  })
})

describe('log out', () => {
  it('logs out from Settings, back to the landing with no tab bar, and logs back in', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/settings')
    await user.click(await screen.findByTestId('log-out'))
    await screen.findByTestId('screen-welcome')
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByTestId('tabbar')).toBeNull()

    await user.click(screen.getByRole('link', { name: 'I already have a dancer · Log in' }))
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('tabbar')
    await waitFor(() => expect(router.state.location.pathname).toBe('/map'))
  })
})

describe('find others, tonight', () => {
  it('offers a quick drill when no dances are on tonight', async () => {
    // A Tuesday: the seed's dances are Thursdays and Sundays.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T15:00:00Z'))
    try {
      renderApp('/find?tab=tonight')
      const empty = await screen.findByTestId('tonight-empty').catch(() => null)
      expect(empty).not.toBeNull()
      expect(screen.getByRole('link', { name: 'Do a quick drill' }).getAttribute('href')).toBe('/train/smart')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('your studio', () => {
  it('has Share at the top right and no menu button (Settings is a tab)', async () => {
    renderApp('/s/u_me')
    expect((await screen.findByRole('link', { name: 'Share my studio' })).getAttribute('href')).toBe('/share/studio')
    expect(screen.queryByTestId('studio-settings')).toBeNull()
  })
  it('Settings is a tab, with no back button', async () => {
    renderApp('/settings')
    await screen.findByTestId('log-out')
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull()
    expect(within(screen.getByTestId('tabbar')).getByRole('link', { name: 'Settings' }).getAttribute('aria-current')).toBe('page')
  })
})

describe('first visit', () => {
  it('with nobody to visit (an unknown inviter), goes straight to your world', async () => {
    const { router } = renderApp('/start/visit?from=nobody_here')
    await screen.findByTestId('screen-map')
    expect(router.state.location.pathname).toBe('/map')
  })
  it("on a friend's link, Log in goes to log in, not the last step of making a dancer", async () => {
    renderApp('/u/maya', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-landing')
    expect((await screen.findByTestId('landing-login')).getAttribute('href')).toBe('/login')
  })
})
