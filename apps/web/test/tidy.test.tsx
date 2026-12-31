// WS-TIDY over the fake client: starter content at sign-up, the content
// view's actions, the dance-card nudge on Home, and the content view showing
// its title once.
import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, SKILLS, STARTER, STARTER_DRILLS, TUTORIAL_CIRCUIT, TUTORIAL_ITEM, friendshipId, starterPick } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { cardNudgeDone, cardNudgePending, showCardNudge } from '../src/features/home/cardNudge.ts'
import { renderApp } from './render.tsx'

describe('starter content at sign-up (fake client)', () => {
  it('a new dancer who picks nothing gets the tutorial, once', async () => {
    const c = createFakeClient({ newUser: true })
    // A player who knows no coach still gets it.
    for (const id of Object.keys(c.db.friendships)) delete c.db.friendships[id]
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: 1, circuits: 1 })
    const lib = await c.library()
    expect(lib.find((l) => l.id === TUTORIAL_CIRCUIT)?.circuit?.id).toBe(TUTORIAL_CIRCUIT)
    expect(await c.addStarter()).toEqual({ added: false, items: 0, circuits: 0 })
    expect(c.db.friendships[friendshipId(c.uid, 'u_wren')]).toBeUndefined()
  })
  it('adds the tutorial, and only the starter drills picked at sign-up', async () => {
    const c = createFakeClient({ newUser: true })
    const pick = ['it_skill_frame_stretch', 'it_skill_char_triples']
    // An older draft's collection ids are left out.
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', starter: [...pick, 'ci_starter_p3_lead'] }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: 3, circuits: 1 })
    const lib = (await c.library()).map((l) => l.id)
    for (const id of [...pick, TUTORIAL_ITEM, TUTORIAL_CIRCUIT]) expect(lib).toContain(id)
    for (const d of STARTER_DRILLS) if (!pick.includes(d.id)) expect(lib).not.toContain(d.id)
    expect(lib.some((id) => id.startsWith('ci_starter_'))).toBe(false)
    await expect(createFakeClient().addStarter({ drills: ['it_maya_bop'] })).rejects.toMatchObject({ code: 'bad_request' })
    await expect(createFakeClient().addStarter({ collections: ['ci_maya_bops'] })).rejects.toMatchObject({ code: 'bad_request' })
  })
  it('the starter drills (packages/shared starter.ts): two for each of five skills, for every level', () => {
    expect(STARTER_DRILLS).toHaveLength(10)
    expect(new Set(STARTER_DRILLS.map((d) => d.id)).size).toBe(10)
    for (const s of SKILLS) expect(STARTER_DRILLS.filter((d) => d.skill === s.id)).toHaveLength(2)
    for (const d of STARTER_DRILLS) {
      expect(STARTER.items).toContain(d.id)
      expect(SEED.items[d.id]).toMatchObject({ type: 'drill', visibility: 'public', title: d.title, tags: ['starter', d.skill] })
      expect(d.blurb.length).toBeGreaterThan(20)
      expect(d.blurb.length).toBeLessThanOrEqual(80)
      expect(d.text.length).toBeLessThanOrEqual(2000)
      // Solo first, then with a partner: leads and follows both told their part.
      expect(d.text).toMatch(/[Ss]olo|Leads|Together/)
      expect(d.text).toMatch(/[Ff]ollow/)
    }
    expect(starterPick([], ['it_skill_timing_prep', 'nope'])).toEqual({ items: [...starterPick([]).items, 'it_skill_timing_prep'], circuits: [TUTORIAL_CIRCUIT] })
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
