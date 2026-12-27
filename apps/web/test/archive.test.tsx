// Archiving drills and collections: kept, but out of the library list and
// practice, under Archived, until restored.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('archiving', () => {
  it('the client keeps the entry and its tags, marks it, and restores it', async () => {
    const c = createFakeClient()
    await c.archiveInLibrary('it_rio_anchor', true)
    const archived = (await c.library()).find((l) => l.id === 'it_rio_anchor')!
    expect(archived.archivedAt).toMatch(/^\d{4}-/)
    expect(archived.tags).toEqual(['anchor'])
    await c.archiveInLibrary('it_rio_anchor', false)
    expect((await c.library()).find((l) => l.id === 'it_rio_anchor')!.archivedAt).toBeUndefined()
    await expect(c.archiveInLibrary('it_nope', true)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('a drill archived from its page leaves the library and practice, and comes back with Restore', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const { router } = renderApp('/c/it_rio_anchor', c)
    await user.click(await screen.findByRole('button', { name: 'Archive this drill' }))
    await screen.findByRole('button', { name: 'Restore this drill' })
    await router.navigate('/library')
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).queryByTestId('lib-it_rio_anchor')).toBeNull())
    expect(within(list).getByTestId('lib-it_rio_sugar')).toBeTruthy()
    // Not on Practice either.
    await router.navigate('/train/practice')
    await screen.findByText('Sugar push stretch')
    await waitFor(() => expect(screen.queryByText('Anchor triple, 8 counts')).toBeNull())
    // Under Archived, with Restore and no Edit.
    await router.navigate('/library')
    await user.click(await screen.findByTestId('library-archived'))
    expect(await screen.findByTestId('library-archived-note')).toBeTruthy()
    expect(screen.getByTestId('library-archived').textContent).toBe('Archived 1')
    const row = await within(screen.getByTestId('library-list')).findByTestId('lib-it_rio_anchor')
    expect(within(row).queryByText('Edit')).toBeNull()
    await user.click(within(row).getByRole('button', { name: /^Restore/ }))
    // Nothing left archived: back to the whole library, with it in.
    await waitFor(() => expect(screen.queryByTestId('library-archived')).toBeNull())
    expect(within(screen.getByTestId('library-list')).getByTestId('lib-it_rio_anchor')).toBeTruthy()
  })

  it('a collection can be archived from its page; one not in your library has no Archive', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const { router } = renderApp('/circuits/ci_rio_warmup', c)
    await user.click(await screen.findByRole('button', { name: 'Archive this collection' }))
    await screen.findByRole('button', { name: 'Restore this collection' })
    expect((await c.library()).find((l) => l.id === 'ci_rio_warmup')!.archivedAt).toBeTruthy()
    await router.navigate('/train')
    expect((await screen.findByTestId('library-summary')).textContent).not.toMatch(/1 collection/)
    await router.navigate('/circuits/ci_maya_anchors')
    await screen.findByTestId('circuit-drills')
    await waitFor(() => expect(screen.queryByTestId('archive')).toBeNull())
  })

  it('an archived drill can be deleted for good: yours is deleted, someone else’s just leaves your library', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const mine = await c.saveItem({ type: 'drill', title: 'My old drill', tags: [], inStudio: false, visibility: 'private' })
    await c.saveToLibrary('item', mine.id)
    await c.archiveInLibrary(mine.id, true)
    await c.archiveInLibrary('it_rio_sugar', true)
    const loose = await c.saveToLibrary('item', 'it_maya_stretch')
    await c.archiveInLibrary(loose.id, true)
    renderApp('/library', c)
    await user.click(await screen.findByTestId('library-archived'))
    // A second tap to be sure; Keep it backs out.
    await user.click(screen.getByRole('button', { name: 'Delete My old drill' }))
    expect(screen.getByTestId(`delete-${mine.id}-confirm`).textContent).toContain('can’t be undone')
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.queryByTestId(`delete-${mine.id}-confirm`)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Delete My old drill' }))
    await user.click(screen.getByTestId(`delete-${mine.id}-yes`))
    await waitFor(() => expect(screen.queryByTestId(`lib-${mine.id}`)).toBeNull())
    expect(await c.item(mine.id)).toBeNull()
    // Maya's: out of my library, still Maya's.
    const name = (await c.item('it_maya_stretch'))!.title
    await user.click(screen.getByRole('button', { name: `Delete ${name}` }))
    expect(screen.getByTestId('delete-it_maya_stretch-confirm').textContent).toContain('Its maker keeps theirs')
    await user.click(screen.getByTestId('delete-it_maya_stretch-yes'))
    await waitFor(() => expect(screen.queryByTestId('lib-it_maya_stretch')).toBeNull())
    expect((await c.library()).some((l) => l.id === 'it_maya_stretch')).toBe(false)
    expect(await c.item('it_maya_stretch')).not.toBeNull()
    // Rio's sugar push is in my Warm-up collection: it stays, and says why.
    await user.click(screen.getByRole('button', { name: 'Delete Sugar push stretch' }))
    expect(screen.getByTestId('delete-it_rio_sugar-confirm').textContent).toMatch(/It’s in your collection “.+”, so it stays/)
    expect(screen.queryByTestId('delete-it_rio_sugar-yes')).toBeNull()
  })
})
