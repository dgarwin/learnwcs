// Discover: other dancers' public drills and collections, listed like the library,
// with the mark here and on the drill's page; and the tutorial's Discover drill.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { inDiscover, STARTER_OWNER, tutorialCircuit, tutorialItems } from '@8bit/shared'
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
    // Top drills and collections count only while ready for Discover (a special tag, a video, instructions).
    const ready = (id: string) => !!c.db.items[id] && inDiscover(c.db.items[id])
    const shownTop = top.filter((t) => ready(t.id))
    const ids = new Set([...shownTop.map((t) => t.id), ...drills.map((d) => d.id), ...cols.filter((x) => x.steps.some((s) => ready(s.itemId))).map((x) => x.id)])
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(ids.size))
    expect(within(list).getAllByTestId('top-drill')).toHaveLength(shownTop.length)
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

  it('the tutorial is one drill: Smart practice', () => {
    const titles = tutorialCircuit().steps.map((s) => tutorialItems()[s.itemId].title)
    expect(titles).toEqual(['Tutorial: Smart practice'])
  })

  it('only drills with a special tag, a video and 100+ characters of instructions; removing the tag takes it out', async () => {
    const c = createFakeClient()
    const ids = async () => (await c.discoverDrills()).map((d) => d.id)
    expect(await ids()).toContain('it_maya_stretch')
    // No special tag (only #connection), no video, short text: not listed even with Discover on.
    expect(await ids()).not.toContain('it_rio_sugar')
    const stretch = c.db.items.it_maya_stretch
    c.db.items.it_maya_stretch = { ...stretch, tags: stretch.tags.filter((t) => t !== 'frame') }
    expect(await ids()).not.toContain('it_maya_stretch')
    c.db.items.it_maya_stretch = { ...stretch, url: undefined }
    expect(await ids()).not.toContain('it_maya_stretch')
    c.db.items.it_maya_stretch = { ...stretch, text: 'Too short.' }
    expect(await ids()).not.toContain('it_maya_stretch')
    c.db.items.it_maya_stretch = { ...stretch, tags: [...stretch.tags.filter((t) => t !== 'frame'), '#Timing'] }
    expect(await ids()).toContain('it_maya_stretch')
  })

  it('the five Discover tags are always on the screen, one tap each; the search is names and creators only', async () => {
    const user = userEvent.setup()
    renderApp('/discover')
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0))
    const row = screen.getByTestId('discover-tags')
    expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['#frame', '#locomotion', '#timing', '#musicality', '#style'])
    expect(screen.queryByTestId('library-tags')).toBeNull()
    await user.click(screen.getByTestId('discover-tag-frame'))
    expect(screen.getByTestId('discover-tag-frame').getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toContain('Stretch and anchor'))
    expect(within(list).queryByText('Anchor triple, 8 counts')).toBeNull()
    await user.click(screen.getByTestId('discover-tag-frame'))
    // A tag typed in the search finds nothing: only names and who made them.
    expect(screen.getByTestId('library-search').getAttribute('placeholder')).toBe('Search by name or creator')
    await user.type(screen.getByTestId('library-search'), '#frame')
    expect(await screen.findByTestId('library-empty')).toBeTruthy()
    await user.clear(screen.getByTestId('library-search'))
    await user.type(screen.getByTestId('library-search'), 'stretch')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toContain('Stretch and anchor'))
  })
})
