// Signed out: a front door with a way in and "Log in", and no tab bar.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeSession } from '../src/data/fakeSession.ts'
import { fakeAuth, setOnboardAuth } from '../src/features/onboarding/auth.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('welcome (signed out)', () => {
  it('shows the landing with both ways in and hides the tab bar', async () => {
    renderApp('/', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-welcome')
    expect(screen.getByTestId('welcome-start-end').getAttribute('href')).toBe('/start')
    expect(screen.getAllByRole('link', { name: /Log in/ }).every((a) => a.getAttribute('href') === '/login')).toBe(true)
    expect(screen.queryByTestId('tabbar')).toBeNull()
    expect(screen.getByTestId('welcome-source').getAttribute('href')).toBe('https://github.com/dgarwin/learnwcs')
    expect(screen.getByTestId('welcome-lede').textContent).toBe('A cutting edge West Coast Swing learning platform.')
    // What “no account” means is behind an ⓘ, not under it.
    expect(screen.getByTestId('welcome-free').textContent).not.toMatch(/deleted/)
    await userEvent.setup().click(screen.getByRole('button', { name: 'About No account needed' }))
    expect(screen.getByTestId('info-modal').textContent).toMatch(/your data is deleted after 7 days of not opening the app/)
  })

  it('shows what the app does, each with a screenshot, and a second way in at the end', async () => {
    renderApp('/', createFakeClient({ newUser: true }))
    const points = await screen.findByTestId('welcome-points')
    const titles = within(points).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['Practice', 'Track', 'Share', 'Discover'])
    const shots = within(points).getAllByRole('img')
    expect(shots.map((i) => i.getAttribute('src'))).toEqual(['/landing/practice.webp', '/landing/progress.webp', '/landing/share.webp', '/landing/discover.webp'])
    for (const i of shots) {
      expect(i.getAttribute('alt')!.length).toBeGreaterThan(20)
      expect(i.getAttribute('loading')).toBe('lazy')
    }
    // One line under each clip.
    expect(within(points).getAllByText(/./, { selector: 'p.welcome-feature-text' })).toHaveLength(4)
    expect(screen.getByTestId('welcome-start-end').getAttribute('href')).toBe('/start')
    // Beside Log in, a yellow Sign up.
    const signup = screen.getByRole('link', { name: 'Sign up' })
    expect(signup.getAttribute('href')).toBe('/start')
    expect(signup.className).toContain('btn-primary')
  })

  it('sends signed-out visitors from member-only tabs to the landing page', async () => {
    for (const path of ['/train', '/friends', '/ranks', '/library']) {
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
    await user.click(await screen.findByRole('link', { name: 'Log in' }))
    await screen.findByTestId('screen-login')
    expect(router.state.location.pathname).toBe('/login')
    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('login-no-dancer')
  })

  it('sends a returning dancer to Train after logging in', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('screen-train')
    expect(router.state.location.pathname).toBe('/train')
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

    await user.click(screen.getByRole('link', { name: 'Log in' }))
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('tabbar')
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
  })
})

describe('a dancer kept only on this phone', () => {
  afterEach(() => {
    fakeSession.email = 'you@example.com'
  })
  it('Not now saves the dancer with no sign-in', async () => {
    const user = userEvent.setup()
    setOnboardAuth(fakeAuth())
    const client = createFakeClient({ newUser: true })
    const { router } = renderApp('/start/save', client)
    const save = await screen.findByTestId('screen-start-save')
    expect(save.textContent).not.toContain('Create an account now')
    // "or" between each way: Google, the email link, and Not now.
    expect(save.querySelectorAll('.onb-or')).toHaveLength(2)
    // A line between your name and Continue with Google.
    const line = screen.getByTestId('save-divider')
    expect(line.compareDocumentPosition(screen.getByRole('textbox', { name: 'Your dancer name' })) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    expect(line.compareDocumentPosition(screen.getByRole('button', { name: 'Continue with Google' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A random name to start with, theirs to change.
    const name = screen.getByRole('textbox', { name: 'Your dancer name' }) as HTMLInputElement
    await waitFor(() => expect(name.value).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/))
    await user.clear(name)
    await user.type(name, 'Gus')
    await user.click(screen.getByTestId('save-later'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
    expect((await client.me())?.displayName).toBe('Gus')
    expect(fakeSession.email).toBeNull()
    setOnboardAuth(undefined)
  })

  it('Settings offers Save your progress instead of Email and Log out, and saving keeps it all', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    fakeSession.email = null
    const { router } = renderApp('/settings', client)
    await user.click(await screen.findByTestId('settings-save'))
    expect(screen.queryByTestId('log-out')).toBeNull()
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/save'))
    expect((await screen.findByTestId('screen-settings-save')).textContent).toMatch(/only on this phone, and they’re deleted after 7 days/)
    const before = Object.keys(client.db.items).length
    await user.type(screen.getByRole('textbox', { name: /email me a sign-in link/i }), 'gus@example.com')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect((await screen.findByTestId('save-progress-done')).textContent).toMatch(/Saved/)
    expect(Object.keys(client.db.items)).toHaveLength(before)
    await user.click(screen.getByRole('link', { name: 'Done' }))
    expect(await screen.findByTestId('log-out')).toBeTruthy()
    expect(screen.queryByTestId('settings-save')).toBeNull()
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
      expect(screen.getByRole('link', { name: 'Do a quick drill' }).getAttribute('href')).toBe('/train/practice')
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
  it('Settings opens from the W menu, not a tab, with no back button', async () => {
    renderApp('/settings')
    await screen.findByTestId('log-out')
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull()
    expect(within(screen.getByTestId('tabbar')).queryByRole('link', { name: 'Settings' })).toBeNull()
  })
})

describe('first visit', () => {
  it('with nobody to visit (an unknown inviter), goes straight to Train', async () => {
    const { router } = renderApp('/start/visit?from=nobody_here')
    await screen.findByTestId('screen-train')
    expect(router.state.location.pathname).toBe('/train')
  })
  it("on a friend's link, Log in goes to log in, not the last step of making a dancer", async () => {
    renderApp('/u/maya', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-landing')
    expect((await screen.findByTestId('landing-login')).getAttribute('href')).toBe('/login')
  })
})
