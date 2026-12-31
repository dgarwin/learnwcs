// Library: long press a row to pick, tap more, then Tag (add or remove one)
// or Delete them all.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { tagsOf } from '../src/features/library/filter.ts'
import { renderApp } from './render.tsx'

/** Holds a row down until it picks. */
async function longPress(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, clientX: 10, clientY: 10 })
  await new Promise((r) => setTimeout(r, 560))
  fireEvent.pointerUp(el)
  fireEvent.click(el)
}

describe('library: pick by long press', () => {
  it('a long press picks a row (and doesn’t open it); taps pick more; Done stops', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/library')
    const list = await screen.findByTestId('library-list')
    const rows = await within(list).findAllByRole('listitem')
    await longPress(rows[0])
    expect(router.state.location.pathname).toBe('/library')
    expect(screen.getByTestId('bulk-count').textContent).toBe('1 picked')
    expect(rows[0].className).toContain('is-picked')
    // Stars give way to ticks.
    expect(within(list).queryAllByRole('button', { name: /^Star / })).toHaveLength(0)
    await user.click(within(rows[1]).getByRole('checkbox'))
    expect(screen.getByTestId('bulk-count').textContent).toBe('2 picked')
    await user.click(within(rows[1]).getByRole('checkbox'))
    expect(screen.getByTestId('bulk-count').textContent).toBe('1 picked')
    await user.click(screen.getByTestId('bulk-all'))
    expect(screen.getByTestId('bulk-count').textContent).toBe(`${rows.length} picked`)
    await user.click(screen.getByTestId('bulk-done'))
    expect(screen.queryByTestId('library-bulk')).toBeNull()
    expect(within(list).getAllByRole('button', { name: /^Star / }).length).toBeGreaterThan(0)
  })

  it('a right click picks too', async () => {
    renderApp('/library')
    const list = await screen.findByTestId('library-list')
    fireEvent.contextMenu((await within(list).findAllByRole('listitem'))[0])
    expect(await screen.findByTestId('bulk-count')).toBeTruthy()
  })

  it('adds a tag to everything picked, then removes it', async () => {
    const c = createFakeClient()
    const user = userEvent.setup()
    renderApp('/library', c)
    const list = await screen.findByTestId('library-list')
    const rows = await within(list).findAllByRole('listitem')
    const ids = rows.slice(0, 2).map((r) => r.getAttribute('data-testid')!.replace(/^lib-/, ''))
    fireEvent.contextMenu(rows[0])
    await user.click(within(rows[1]).getByRole('checkbox'))
    await user.click(screen.getByTestId('bulk-tag'))
    await user.type(screen.getByLabelText('Tag'), 'Warm Up')
    await user.click(screen.getByTestId('bulk-tag-add'))
    expect((await screen.findByTestId('bulk-tag-msg')).textContent).toBe('Added to 2 of 2.')
    const lib = await c.library()
    for (const id of ids) expect(tagsOf(lib.find((e) => e.id === id)!)).toContain('warm-up')
    // The tags they have are a tap away.
    await waitFor(() => expect(screen.getByRole('button', { name: '#warm-up' })).toBeTruthy())
    await user.click(screen.getByRole('button', { name: '#warm-up' }))
    await user.click(screen.getByTestId('bulk-tag-remove'))
    expect((await screen.findByTestId('bulk-tag-msg')).textContent).toBe('Removed from 2 of 2.')
    const after = await c.library()
    for (const id of ids) expect(tagsOf(after.find((e) => e.id === id)!)).not.toContain('warm-up')
  })

  it('deletes everything picked: yours for good, others’ out of your library', async () => {
    const c = createFakeClient()
    const me = (await c.me())!
    const made = await c.saveItem({ type: 'drill', title: 'Mine to delete', tags: [], inStudio: false, visibility: 'private' })
    await c.saveToLibrary('item', made.id)
    const user = userEvent.setup()
    renderApp('/library', c)
    const list = await screen.findByTestId('library-list')
    await within(list).findByTestId(`lib-${made.id}`)
    const lib = await c.library()
    const mine = lib.find((e) => e.item?.owner.id === me.id)!
    // Someone else's collection (their drills stay: a saved drill isn't taken out with it).
    const theirs = lib.find((e) => e.circuit && e.circuit.owner.id !== me.id)!
    fireEvent.contextMenu(within(list).getByTestId(`lib-${mine.id}`))
    await user.click(within(list).getByTestId(`pick-${theirs.id}`))
    await user.click(screen.getByTestId('bulk-delete'))
    expect(screen.getByTestId('bulk-delete-mine').textContent).toMatch(/^1 drill you made: gone for good/)
    expect(screen.getByTestId('bulk-delete-others').textContent).toMatch(/^1 collection someone else made: taken out of your library/)
    await user.click(screen.getByTestId('bulk-delete-yes'))
    await waitFor(() => expect(screen.queryByTestId('library-bulk')).toBeNull())
    const after = await c.library()
    expect(after.find((e) => e.id === mine.id)).toBeUndefined()
    expect(after.find((e) => e.id === theirs.id)).toBeUndefined()
    expect(await c.item(mine.item!.id)).toBeNull()
    expect(await c.circuit(theirs.circuit!.id)).not.toBeNull()
  })
})
