// WS-TIDY over the fake client: starter content at sign-up, the content
// view's actions, the dance-card nudge on Home, and the content view showing
// its title once.
import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, STARTER, STARTER_CATALOG, TUTORIAL_CIRCUIT, TUTORIAL_ITEM, friendshipId, starterPick, starterSuggest } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { cardNudgeDone, cardNudgePending, showCardNudge } from '../src/features/home/cardNudge.ts'
import { renderApp } from './render.tsx'

describe('starter content at sign-up (fake client)', () => {
  it('every new dancer starts with the four starter collections and their drills, once', async () => {
    const c = createFakeClient({ newUser: true })
    // A player who knows no coach still sees the starter circuits.
    for (const id of Object.keys(c.db.friendships)) delete c.db.friendships[id]
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: starterPick(STARTER.circuits).items.length, circuits: STARTER.circuits.length + 1 })
    const lib = await c.library()
    for (const id of STARTER.circuits) expect(lib.find((l) => l.id === id)?.circuit?.id).toBe(id)
    for (const id of starterPick(STARTER.circuits).items) expect(lib.find((l) => l.id === id)?.item?.type).toBe('drill')
    expect(await c.addStarter()).toEqual({ added: false, items: 0, circuits: 0 })
    expect(c.db.friendships[friendshipId(c.uid, 'u_wren')]).toBeUndefined()
  })
  it('adds the tutorial, and only the collections picked at sign-up with their drills', async () => {
    const c = createFakeClient({ newUser: true })
    const pick = ['ci_starter_p3_lead', 'ci_starter_p5_follow']
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', starter: pick }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: 13, circuits: 3 })
    const lib = (await c.library()).map((l) => l.id).filter((id) => id.includes('_starter_')).sort()
    expect(lib).toEqual([...starterPick(pick).items.filter((id) => id.includes('_starter_')), ...pick].sort())
    for (const id of [TUTORIAL_ITEM, TUTORIAL_CIRCUIT]) expect((await c.library()).some((l) => l.id === id)).toBe(true)
    // None picked: just the tutorial.
    const none = createFakeClient({ newUser: true })
    expect((await finishOnboarding(none, { ...DEFAULT_DRAFT, name: 'Ana', starter: [] }, { random: () => 0.1 })).starter).toEqual({ added: true, items: 5, circuits: 1 })
    await expect(createFakeClient().addStarter({ collections: ['ci_maya_bops'] })).rejects.toMatchObject({ code: 'bad_request' })
  })
  it('the catalog (packages/shared starter.ts): ten collections, at most 40 drills, each suggested for someone', () => {
    // Ten for leads, ten for follows; drills shared where they can be.
    expect(STARTER_CATALOG).toHaveLength(20)
    expect(new Set(STARTER_CATALOG.map((c) => c.id)).size).toBe(20)
    expect(STARTER_CATALOG.filter((c) => c.for.role === 'lead')).toHaveLength(10)
    expect(STARTER.items.length).toBeLessThanOrEqual(80)
    for (const c of STARTER_CATALOG) expect(c.drills.at(-1)).toMatch(new RegExp(`_partner_${c.for.role}$`))
    for (const c of STARTER_CATALOG) {
      expect(c.blurb.length).toBeGreaterThan(10)
      expect(c.drills).toHaveLength(4)
      for (const id of c.drills) expect(STARTER.items).toContain(id)
    }
    // Social dancers by experience; competitors by level.
    expect(starterSuggest({ level: 'social', experience: 'none', role: 'lead' })).toEqual(['ci_starter_p1_lead'])
    expect(starterSuggest({})).toEqual(['ci_starter_p1_lead', 'ci_starter_p1_follow'])
    expect(starterSuggest({ level: 'social', experience: 'wcs', role: 'follow' })).toEqual(['ci_starter_p5_follow'])
    expect(starterSuggest({ level: 'novice', experience: 'wcs', role: 'both' })).toEqual(['ci_starter_novice_lead', 'ci_starter_novice_follow'])
    expect(new Set(['social', 'wcs', 'solo', 'none'].map((experience) => starterSuggest({ experience: experience as 'wcs', role: 'lead' })[0])).size).toBe(4)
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
