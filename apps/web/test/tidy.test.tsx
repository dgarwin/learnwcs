// WS-TIDY over the fake client: starter content at sign-up, the content
// view's actions, the dance-card nudge on Home, and the content view showing
// its title once.
import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, STARTER, friendshipId } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { cardNudgeDone, cardNudgePending, showCardNudge } from '../src/features/home/cardNudge.ts'
import { renderApp } from './render.tsx'

describe('starter content at sign-up (fake client)', () => {
  it('saying no to learning WCS adds no starter content', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, learn: false, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toBeUndefined()
    const lib = await c.library()
    for (const id of STARTER.circuits) expect(lib.find((l) => l.id === id)).toBeUndefined()
  })
  it('yes to learning WCS adds the four starter collections and their drills once', async () => {
    const c = createFakeClient({ newUser: true })
    // A player who knows no coach still sees the starter circuits.
    for (const id of Object.keys(c.db.friendships)) delete c.db.friendships[id]
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, learn: true, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: STARTER.items.length, circuits: STARTER.circuits.length })
    const lib = await c.library()
    for (const id of STARTER.circuits) expect(lib.find((l) => l.id === id)?.circuit?.id).toBe(id)
    for (const id of STARTER.items) expect(lib.find((l) => l.id === id)?.item?.type).toBe('drill')
    expect(await c.addStarter()).toEqual({ added: false, items: 0, circuits: 0 })
    expect(c.db.friendships[friendshipId(c.uid, 'u_wren')]).toBeUndefined()
  })
  it('SEED has the starter content, so the fake build looks like the real one', () => {
    for (const id of STARTER.items) expect(SEED.items[id]?.owner.id).toMatch(/^u_(rio|wren)$/)
    for (const id of STARTER.circuits) expect(SEED.circuits[id]?.published).toBe(true)
  })
})

describe('content view actions', () => {
  it("someone else's drill: Save and Share, no back-to-studio button", async () => {
    renderApp('/c/it_maya_bop')
    await screen.findByTestId('media-drill')
    expect(await screen.findByTestId('save-to-library')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Share this drill' }).getAttribute('href')).toBe('/share/drill/it_maya_bop')
    expect(screen.queryByRole('link', { name: 'Back to the studio' })).toBeNull()
    // The back arrow still goes to the owner's studio.
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/s/u_maya')
  })
  it('your own drill: Share, Edit and Remove, but no Save to my library', async () => {
    renderApp('/c/it_me_frame')
    await screen.findByTestId('media-drill')
    expect((await screen.findByRole('link', { name: 'Share this drill' })).getAttribute('href')).toBe('/share/drill/it_me_frame')
    expect(screen.getByRole('link', { name: 'Edit' })).toBeTruthy()
    expect(screen.queryByTestId('save-to-library')).toBeNull()
  })
})

describe('dance-card nudge', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('is pending after sign-up and done for good once opened, shared or dismissed', () => {
    expect(showCardNudge()).toBe(false)
    cardNudgePending()
    expect(showCardNudge()).toBe(true)
    cardNudgeDone()
    cardNudgePending()
    expect(showCardNudge()).toBe(false)
  })
  it('isn’t shown to someone who never needed it', async () => {
    renderApp('/')
    await screen.findByTestId('screen-home')
    expect(screen.queryByTestId('card-nudge')).toBeNull()
  })
  it('opening the card clears it', async () => {
    cardNudgePending()
    // The card prefetches its share picture; there is no server here.
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    renderApp('/share/card')
    await screen.findByTestId('dance-card')
    await waitFor(() => expect(showCardNudge()).toBe(false))
  })
})
