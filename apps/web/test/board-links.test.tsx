import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('leaderboard names open studios', () => {
  it('a row and a podium name go to that dancer’s studio', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const { router } = renderApp('/leaderboards/global', c)
    const rest = await screen.findByTestId('board-rest')
    const first = within(rest).getAllByRole('link')[0]
    const uid = first.getAttribute('href')!.split('/').pop()!
    await user.click(first)
    await waitFor(() => expect(router.state.location.pathname).toBe(`/s/${uid}`))
    await screen.findByTestId('screen-studio')
    await router.navigate('/leaderboards/global')
    const podium = await screen.findByTestId('podium')
    expect(within(podium).getAllByRole('link').length).toBe(3)
  })

  it('a stranger (no profile to read) shows their name, dancer and public things', async () => {
    const c = createFakeClient()
    const { db } = c
    // Rio, as someone you can't read the profile of: only the board knows them.
    const look = db.users.u_rio.sprite
    delete (db.users as Record<string, unknown>).u_rio
    const { router } = renderApp('/leaderboards/global', c)
    await screen.findByTestId('podium')
    await router.navigate('/s/u_rio', { state: { name: 'Coach Rio', sprite: look } })
    expect(await screen.findByRole('heading', { level: 1, name: 'Coach Rio’s studio' })).toBeTruthy()
    expect(screen.getByTestId('studio-stranger')).toBeTruthy()
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0))
  })
})
