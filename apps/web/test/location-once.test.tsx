// Your location is asked for once. "Use my location", on the Friends map or
// in Settings › Location, sets the Local board's area and puts the nearest
// dance on your map; after that, neither asks again.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { geohash } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { fakeSession } from '../src/data/fakeSession.ts'
import { LOOKED_UP } from '../src/features/settings/here.ts'
import { renderApp } from './render.tsx'

let asked = 0
const at = (latitude: number, longitude: number) => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok: PositionCallback) => { asked++; ok({ coords: { latitude, longitude, accuracy: 10 } } as GeolocationPosition) } },
  })
}
/** u_me with no dance on their map and no location set: the map asks. */
function noPlaces() {
  const c = createFakeClient()
  for (const k of Object.keys(c.db.places)) if (k.startsWith(`${c.db.me}/`) || k.startsWith('u_me/')) delete c.db.places[k]
  delete c.db.locations.u_me
  return c
}

beforeEach(() => {
  asked = 0
  localStorage.removeItem(LOOKED_UP)
})
afterEach(() => localStorage.removeItem(LOOKED_UP))

describe('location, asked once', () => {
  it('on the map, it saves the Local area too and never asks again, even with no dance nearby', async () => {
    const user = userEvent.setup()
    const c = noPlaces()
    at(-33.87, 151.21) // far from every dance
    const first = renderApp('/friends', c)
    await user.click(await screen.findByTestId('local-dance-go'))
    await waitFor(() => expect(c.db.locations.u_me?.geohash4).toBe(geohash.encode(-33.87, 151.21, 4)))
    expect((await screen.findByTestId('local-dance')).textContent).toMatch(/No dances we know of/)
    expect(screen.queryByTestId('local-dance-go')).toBeNull()
    first.unmount()
    renderApp('/friends', c)
    await screen.findByTestId('screen-map')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('local-dance')).toBeNull()
    expect(asked).toBe(1)
  })

  it('set in Settings › Location, the map doesn’t ask, and your local dance is on it', async () => {
    const user = userEvent.setup()
    const c = noPlaces()
    at(40.7128, -74.006)
    const first = renderApp('/settings/location', c)
    await user.click(await screen.findByTestId('location-near-me'))
    await waitFor(() => expect(c.db.locations.u_me?.geohash4).toBe('dr5r'))
    first.unmount()
    localStorage.removeItem(LOOKED_UP) // another phone: the saved area is enough
    renderApp('/friends', c)
    await screen.findByTestId('screen-map')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('local-dance')).toBeNull()
    expect(asked).toBe(1)
  })
})

describe('Save your progress', () => {
  it('a guest sees it at the bottom of Train; it opens the sign-in', async () => {
    const user = userEvent.setup()
    const c = createFakeClient() // a new client signs in again: be a guest after it
    fakeSession.email = null
    // A dancer made an hour ago.
    const me = await c.me()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.parse(me!.createdAt) + 60 * 60 * 1000)
    const { router } = renderApp('/train', c)
    await screen.findByTestId('start-practice')
    const card = await screen.findByTestId('train-save')
    expect(card.textContent).toMatch(/Save your progress/)
    // Not outlined yet.
    expect(card.className).not.toContain('is-urgent')
    vi.useRealTimers()
    await user.click(card)
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/save'))
    fakeSession.email = 'you@example.com'
  })
  it('outlined in gold once the dancer is 48 hours old', async () => {
    const c = createFakeClient()
    fakeSession.email = null
    const me = await c.me()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.parse(me!.createdAt) + 48 * 60 * 60 * 1000)
    renderApp('/train', c)
    expect((await screen.findByTestId('train-save')).className).toContain('is-urgent')
    vi.useRealTimers()
    fakeSession.email = 'you@example.com'
  })
  it('signed in, Train has no such card', async () => {
    renderApp('/train')
    await screen.findByTestId('start-practice')
    expect(screen.queryByTestId('train-save')).toBeNull()
  })
})
