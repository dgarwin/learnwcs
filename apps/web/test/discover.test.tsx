// Discover: other dancers' public drills and collections, Top drills first,
// with the mark here and on the drill's page; and the tutorial's Discover drill.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { STARTER_OWNER, tutorialCircuit, tutorialItems } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('Discover', () => {
  it('lists Top drills first, with the mark and how many saved them, then the newest; never the starter drills', async () => {
    const c = createFakeClient()
    const top = await c.topDrills()
    renderApp('/discover', c)
    const list = await screen.findByTestId('discover-top')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(top.length))
    expect(within(list).getAllByTestId('top-drill')[0].textContent).toBe(`★ Top drill· saved by ${top[0].copies} dancers`)
    const fresh = screen.getByTestId('discover-drills')
    for (const it of await c.discoverDrills()) expect(it.owner.id).not.toBe(STARTER_OWNER)
    // A top drill isn't listed twice.
    for (const t of top) expect(within(fresh).queryByTestId(`discover-${t.id}`)).toBeNull()
  })

  it('searches by name or tag, and shows collections', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    renderApp('/discover', c)
    await screen.findByTestId('discover-drills')
    await user.type(screen.getByTestId('discover-search'), 'zzzz-nothing')
    expect((await screen.findAllByTestId('discover-empty')).length).toBeGreaterThan(0)
    await user.clear(screen.getByTestId('discover-search'))
    await user.click(screen.getByRole('button', { name: 'Collections' }))
    const cols = await screen.findByTestId('discover-collections')
    const want = await c.discoverCollections()
    await waitFor(() => expect(within(cols).getAllByRole('listitem')).toHaveLength(want.length))
  })

  it('a top drill carries the mark on its own page, with Save to my library', async () => {
    const c = createFakeClient()
    const [first] = await c.topDrills()
    renderApp(`/c/${first.id}`, c)
    expect((await screen.findByTestId('top-drill')).textContent).toContain('Top drill')
    expect(await screen.findByTestId('save-to-library')).toBeTruthy()
  })

  it('the tutorial has a drill about Discover', () => {
    const titles = tutorialCircuit().steps.map((s) => tutorialItems()[s.itemId].title)
    expect(titles).toEqual(['Tutorial 1: complete a drill', 'Tutorial 2: make a collection', 'Tutorial 3: share your drills', 'Tutorial 4: discover drills', 'Tutorial 5: add a friend'])
  })
})
