// WS-TIDY over the fake client: any item can be a smart drill
// (addToSmartDrills, the library's and content view's actions, the circuit
// builder), starter content at sign-up, the dance-card nudge on Home, and the
// content view showing its title once.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED, STARTER, friendshipId, sm2 } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { cardNudgeDone, cardNudgePending, showCardNudge } from '../src/features/home/cardNudge.ts'
import { isSmart, smartTargets } from '../src/features/library/smart.ts'
import { renderApp } from './render.tsx'

const ALL = Number.MAX_SAFE_INTEGER
const NOW = new Date(SEED.now)
const smartIds = async (c: ReturnType<typeof createFakeClient>) => (await c.dueDrills(ALL)).map((d) => d.item.id)

describe('addToSmartDrills (fake client)', () => {
  it('makes a note smart: saved to the library, a fresh state due now, in the queue', async () => {
    const c = createFakeClient()
    expect(await smartIds(c)).not.toContain('it_maya_note')
    expect(await c.addToSmartDrills('it_maya_note')).toEqual(sm2.newDrillState(NOW))
    expect(c.db.library['u_me/it_maya_note']).toMatchObject({ kind: 'item', id: 'it_maya_note' })
    expect(await smartIds(c)).toContain('it_maya_note')
  })
  it('counts any library item with a drill state, not only drills; drills count without one', async () => {
    const c = createFakeClient()
    // In the library (seeded) but a video with no state: not smart until added.
    expect(await smartIds(c)).not.toContain('it_maya_video')
    await c.addToSmartDrills('it_maya_video')
    expect(await smartIds(c)).toContain('it_maya_video')
    // Out of the library, out of the queue, whatever its state.
    await c.removeFromLibrary('it_maya_video')
    expect(await smartIds(c)).not.toContain('it_maya_video')
  })
  it('keeps a schedule already there, and refuses what you can’t see', async () => {
    const c = createFakeClient()
    const before = structuredClone(c.db.drills['u_me/it_rio_anchor'])
    expect(await c.addToSmartDrills('it_rio_anchor')).toEqual(before)
    await expect(c.addToSmartDrills('it_nope')).rejects.toMatchObject({ code: 'not_found' })
  })
  it('a circuit is smart when every step is', () => {
    const lib = (over: object) => ({ id: 'x', kind: 'circuit' as const, tags: [], savedAt: SEED.now, ...over })
    const circuit = { ...SEED.circuits.ci_rio_warmup, id: 'ci_rio_warmup' }
    expect(smartTargets(lib({ circuit }))).toEqual(['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar'])
    expect(isSmart(lib({ circuit }), new Set(['it_wren_walk', 'it_rio_anchor']))).toBe(false)
    expect(isSmart(lib({ circuit }), new Set(['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar']))).toBe(true)
  })
})

describe('starter content at sign-up (fake client)', () => {
  it('saying no to learning WCS adds no starter content', async () => {
    const c = createFakeClient({ newUser: true })
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, learn: false, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toBeUndefined()
    const lib = await c.library()
    for (const id of STARTER.circuits) expect(lib.find((l) => l.id === id)).toBeUndefined()
  })
  it('yes to learning WCS adds the four starter circuits and their drills once; the drills are smart', async () => {
    const c = createFakeClient({ newUser: true })
    // A player who knows no coach still sees the starter circuits.
    for (const id of Object.keys(c.db.friendships)) delete c.db.friendships[id]
    const res = await finishOnboarding(c, { ...DEFAULT_DRAFT, learn: true, name: 'Sam Rivera' }, { random: () => 0.1 })
    expect(res.starter).toEqual({ added: true, items: STARTER.items.length, circuits: STARTER.circuits.length })
    const lib = await c.library()
    for (const id of STARTER.circuits) expect(lib.find((l) => l.id === id)?.circuit?.id).toBe(id)
    for (const id of STARTER.items) expect(lib.find((l) => l.id === id)?.item?.type).toBe('drill')
    expect(await smartIds(c)).toEqual(expect.arrayContaining([...STARTER.items]))
    expect(await c.addStarter()).toEqual({ added: false, items: 0, circuits: 0 })
    expect(c.db.friendships[friendshipId(c.uid, 'u_wren')]).toBeUndefined()
  })
  it('SEED has the starter content, so the fake build looks like the real one', () => {
    for (const id of STARTER.items) expect(SEED.items[id]?.owner.id).toMatch(/^u_(rio|wren)$/)
    for (const id of STARTER.circuits) expect(SEED.circuits[id]?.published).toBe(true)
  })
})

describe('library and content view: Add to smart drills', () => {
  it('a library row adds a video, then shows it as Smart', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/library')
    const row = await screen.findByTestId('lib-it_maya_video')
    await user.click(within(row).getByRole('button', { name: 'Make Stretch and anchor demo a smart drill' }))
    await waitFor(() => expect(within(screen.getByTestId('lib-it_maya_video')).getByText('Smart')).toBeTruthy())
    expect(within(screen.getByTestId('lib-it_maya_video')).queryByRole('button', { name: /a smart drill$/ })).toBeNull()
    expect(await smartIds(client)).toContain('it_maya_video')
    // Drills are smart already: no button.
    expect(within(screen.getByTestId('lib-it_rio_anchor')).queryByRole('button', { name: /a smart drill$/ })).toBeNull()
  })
  it('a circuit row adds every step', async () => {
    const user = userEvent.setup()
    // Take one of the warm-up's drills out of the library: the circuit is no longer all smart.
    const client = createFakeClient()
    await client.removeFromLibrary('it_rio_sugar')
    renderApp('/library', client)
    const row = await screen.findByTestId('lib-ci_rio_warmup')
    await user.click(await within(row).findByRole('button', { name: 'Make Ten-minute warm-up a smart drill' }))
    await waitFor(() => expect(within(screen.getByTestId('lib-ci_rio_warmup')).getByText('Smart')).toBeTruthy())
    expect(await smartIds(client)).toContain('it_rio_sugar')
  })
  it("someone else's note: Save and Share, no smart drills or back-to-studio buttons", async () => {
    renderApp('/c/it_maya_note')
    await screen.findByTestId('media-note')
    expect(await screen.findByTestId('save-to-library')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Share/ })).toBeTruthy()
    expect(screen.queryByTestId('add-to-smart')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Back to the studio' })).toBeNull()
    // The back arrow still goes to the owner's studio.
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/s/u_maya')
  })
  it('your own note: Share, Edit and Remove, but no Save to my library', async () => {
    renderApp('/c/it_me_note')
    await screen.findByTestId('media-note')
    expect(await screen.findByRole('button', { name: /Share/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Edit' })).toBeTruthy()
    expect(screen.queryByTestId('save-to-library')).toBeNull()
  })
  it('a drill has no extra button: saving it is what makes it smart', async () => {
    renderApp('/c/it_wren_walk')
    await screen.findByTestId('save-to-library')
    expect(screen.queryByTestId('add-to-smart')).toBeNull()
  })
  it('the circuit builder’s switch adds every step, not only drills', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/circuits/new')
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Mixed')
    for (const title of ['Stretch and anchor demo', 'Anchor triple, 8 counts']) {
      await user.click(screen.getByRole('button', { name: '+ Add from my library' }))
      await user.click(within(await screen.findByTestId('circuit-candidates')).getByRole('button', { name: new RegExp(title) }))
    }
    await user.click(screen.getByRole('switch', { name: 'Add to smart drills' }))
    await user.click(screen.getByRole('button', { name: 'Save circuit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
    expect(await smartIds(client)).toEqual(expect.arrayContaining(['it_maya_video', 'it_rio_anchor']))
  })
})

describe('dance-card nudge on Home', () => {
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
  it('links to the card, and “Not now” puts it away', async () => {
    const user = userEvent.setup()
    cardNudgePending()
    renderApp('/')
    const card = await screen.findByTestId('card-nudge')
    expect(within(card).getByRole('heading', { name: 'Your dance card is ready' })).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'See my card' }).getAttribute('href')).toBe('/share/card')
    await user.click(within(card).getByRole('button', { name: 'Not now' }))
    expect(screen.queryByTestId('card-nudge')).toBeNull()
    expect(showCardNudge()).toBe(false)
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
