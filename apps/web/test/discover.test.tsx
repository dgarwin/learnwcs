// Discover: other dancers' public drills and collections, listed like the library,
// with the mark here and on the drill's page; and the tutorial's Discover drill.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { STARTER_OWNER, tutorialCircuit, tutorialItems } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('Discover', () => {
  it('lists drills and collections like the library, each with Save; Top drills carry the mark; never the starter drills', async () => {
    const c = createFakeClient()
    const top = await c.topDrills()
    const drills = await c.discoverDrills()
    const cols = await c.discoverCollections()
    renderApp('/discover', c)
    const list = await screen.findByTestId('library-list')
    const ids = new Set([...top.map((t) => t.id), ...drills.map((d) => d.id), ...cols.map((x) => x.id)])
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(ids.size))
    expect(within(list).getAllByTestId('top-drill')).toHaveLength(top.length)
    expect(within(list).getAllByTestId('top-drill')[0].textContent).toBe('★ Top drill')
    for (const it of drills) expect(it.owner.id).not.toBe(STARTER_OWNER)
    expect(within(list).getByTestId(`save-${cols[0].id}`)).toBeTruthy()
    expect(screen.getByTestId('library-search')).toBeTruthy()
    expect(screen.queryByTestId('library-add')).toBeNull()
  })

  it('searches by name or tag, and saves one to your library', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const [col] = await c.discoverCollections()
    renderApp('/discover', c)
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0))
    await user.type(screen.getByTestId('library-search'), 'zzzz-nothing')
    expect(await screen.findByTestId('library-empty')).toBeTruthy()
    await user.clear(screen.getByTestId('library-search'))
    const save = await within(list).findByTestId(`save-${col.id}`)
    if (save.textContent === 'Saved') {
      await user.click(save)
      await waitFor(() => expect(save.textContent).toBe('Save'))
    }
    await user.click(save)
    await waitFor(async () => expect((await c.library()).some((l) => l.id === col.id)).toBe(true))
  })

  it('a top drill carries the mark on its own page, with Save to my library', async () => {
    const c = createFakeClient()
    const [first] = await c.topDrills()
    renderApp(`/c/${first.id}`, c)
    expect((await screen.findByTestId('top-drill')).textContent).toContain('Top drill')
    expect(await screen.findByTestId('save-to-library')).toBeTruthy()
  })

  it('the tutorial is the key parts of a drill: a session, record and delay, how hard it was', () => {
    const titles = tutorialCircuit().steps.map((s) => tutorialItems()[s.itemId].title)
    expect(titles).toEqual(['Tutorial 1: a training session', 'Tutorial 2: record and delay', 'Tutorial 3: how hard was it?'])
  })
})
