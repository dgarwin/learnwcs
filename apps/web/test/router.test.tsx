// Every route renders its shell against the fake client, in the right layout.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ROUTES } from '../../../e2e/routes.ts'
import { renderApp } from './render.tsx'

describe('router', () => {
  it.each(ROUTES)('$path renders $testid', async ({ path, testid, tabbar }) => {
    renderApp(path)
    const el = await screen.findByTestId(testid)
    expect(within(el).getAllByRole('heading', { level: 1 })).toHaveLength(1)
    // Wait for queries to settle so the shell shows data, not a spinner.
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    if (tabbar) expect(screen.getByTestId('tabbar')).toBeTruthy()
    else expect(screen.queryByTestId('tabbar')).toBeNull()
  })

  it('unknown paths show the 404 page', async () => {
    renderApp('/no/such/page')
    expect(await screen.findByTestId('screen-not-found')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Go home' }).getAttribute('href')).toBe('/')
  })

  it('an unknown onboarding step or share kind is a 404', async () => {
    renderApp('/start/nope')
    expect(await screen.findByTestId('screen-not-found')).toBeTruthy()
  })

  it('a screen that throws shows the error boundary, not a blank page', async () => {
    const { router, client } = renderApp('/')
    await screen.findByTestId('screen-home')
    // A malformed profile (an object where text belongs) makes the studio throw while rendering.
    const real = client.user.bind(client)
    client.user = async (uid) => ({ ...(await real(uid))!, catchphrase: {} as unknown as string })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await act(() => router.navigate('/s/u_maya'))
    expect(await screen.findByTestId('screen-error')).toBeTruthy()
  })
})

describe('screens show seed data from the fake client', () => {
  it('there is no Home screen: a signed-in dancer opens on Train', async () => {
    const { router } = renderApp('/')
    await screen.findByTestId('screen-train')
    expect(router.state.location.pathname).toBe('/train')
  })

  it('a landing page shows that profile’s name and catchphrase', async () => {
    renderApp('/u/maya')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya wants to be your dance friend' })).toBeTruthy()
    expect(screen.getByTestId('catchphrase').textContent).toBe('Stretch it out!')
  })

  it('an unknown handle still lands, without a profile', async () => {
    renderApp('/u/nobody_here')
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t find that dancer' })).toBeTruthy()
  })

  it('Leaderboards shows each board’s top three; See all lists the friends board', async () => {
    renderApp('/leaderboards')
    for (const tab of ['friends', 'scene', 'global']) {
      const top = await screen.findByTestId(`board-${tab}`)
      await waitFor(() => expect(within(top).getAllByRole('listitem')).toHaveLength(3))
      expect(within(top).queryByTestId('board-rest')).toBeNull()
    }
    await userEvent.setup().click(screen.getByTestId('board-more-friends'))
    expect(await screen.findByTestId('screen-ranks-board')).toBeTruthy()
    const board = await screen.findByTestId('board-friends')
    await waitFor(() => expect(within(board).getAllByRole('listitem').length).toBe(8))
    for (const name of ['You', 'Maya', 'Coach Rio', 'Coach Wren', 'Jun', 'Priya', 'Theo', 'Lena']) {
      expect(within(board).getByText(name)).toBeTruthy()
    }
    expect(within(board).queryByText('Omar')).toBeNull()
  })

  it('a studio shows its owner and items', async () => {
    renderApp('/s/u_maya')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s studio' })).toBeTruthy()
    expect(await screen.findByText('Stretch and anchor')).toBeTruthy()
  })

  it('an event page shows the event', async () => {
    renderApp('/e/ev_bop')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bop Night' })).toBeTruthy()
    expect(await screen.findByText('Thursdays · 8 pm to 11:30 pm · Community hall, Bethesda')).toBeTruthy()
  })
  it('a poster code adds the event (S14)', async () => {
    renderApp('/e/code/SUNSOC')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sunday Social is in your world' })).toBeTruthy()
    expect(screen.getByText('New place in your world')).toBeTruthy()
  })
})
