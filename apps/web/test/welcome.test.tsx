// Signed out: a front door with "Make my dancer" and "Log in", and no tab bar.
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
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

  it('hides the tab bar on other tabbed routes too', async () => {
    renderApp('/train', createFakeClient({ newUser: true }))
    await new Promise((r) => setTimeout(r, 50))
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

  it('sends a returning dancer home after logging in', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByTestId('screen-home')
    expect(router.state.location.pathname).toBe('/')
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
    expect(router.state.location.pathname).toBe('/')
  })
})
