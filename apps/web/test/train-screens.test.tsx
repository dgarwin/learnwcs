// WS-TRAIN screens over the fake client: Train (S15) in its two parts,
// Practice, the drill player and session done (S16–S18), logging practice,
// the library and editing in it (S19, S20) and the circuit editor (S21).
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'
import { SEED } from '@8bit/shared'


/** A fake world with a video in my library, saved before videos were removed. */
function withOldVideo() {
  const c = createFakeClient()
  c.db.items.it_old_video = {
    owner: { kind: 'user', id: 'u_maya' }, type: 'video', title: 'Old video', tags: [], // no link: an old video with a link reads as a drill
    inStudio: true, visibility: 'friends', createdAt: SEED.now,
  }
  c.db.library['u_me/it_old_video'] = { kind: 'item', id: 'it_old_video', tags: [], savedAt: SEED.now }
  return c
}

describe('Train (S15)', () => {
  it('is three ways to practice; Library and History are tabs; nothing about the studio', async () => {
    renderApp('/train')
    expect(await screen.findByRole('heading', { level: 1, name: 'Practice' })).toBeTruthy()
    // Three cards alike: a name, one sentence, and a button.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Smart practice', 'Quick practice', 'Saved practice'])
    expect(screen.getByTestId('way-smart').getAttribute('href')).toBe('/train/smart')
    for (const card of screen.getByTestId('part-practice').children) {
      expect(card.className).toContain('train-way')
      expect(card.querySelector('p')?.textContent?.trim()).toBeTruthy()
    }
    // The objective is typed in the player, not here.
    expect(screen.queryByRole('textbox', { name: 'Goal' })).toBeNull()
    await waitFor(() => expect(screen.getByTestId('way-saved').getAttribute('href')).toBe('/train/practice?show=collections'))
    expect(screen.queryByRole('link', { name: 'Log it' })).toBeNull()
    expect(screen.queryByTestId('part-library')).toBeNull()
    expect(screen.queryByTestId('train-board')).toBeNull()
    const tabs = await screen.findByTestId('tabbar')
    expect(within(tabs).getByRole('link', { name: 'Library' }).getAttribute('href')).toBe('/library')
    expect(within(tabs).getByRole('link', { name: 'History' }).getAttribute('href')).toBe('/ranks')
    // No Share button up top any more.
    expect(screen.queryByRole('link', { name: 'Share my practice' })).toBeNull()
    expect(screen.getByTestId('part-practice').textContent).not.toMatch(/studio/i)
    // Nothing guilt-tripping on Train.
    expect(document.body.textContent).not.toMatch(/streak|missed|you haven/i)
  })
})

describe('Practice: choose drills and collections, play them all', () => {
  it('picks a drill and a collection in order and plays them as one session, counted in drills', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/train/practice')
    expect(await screen.findByRole('heading', { level: 1, name: 'Saved practice' })).toBeTruthy()
    const start = screen.getByTestId('practice-start') as HTMLButtonElement
    expect(start.disabled).toBe(true)
    const anchor = await screen.findByTestId('pick-it_rio_anchor')
    await user.click(within(anchor).getByRole('button', { name: /^Anchor triple, 8 counts/ }))
    expect(within(anchor).getByRole('button', { name: /^Anchor triple/ }).getAttribute('aria-pressed')).toBe('true')
    // No lengths to set: drills are counted, not timed.
    expect(screen.queryByRole('button', { name: /More time|Less time/ })).toBeNull()
    await user.click(within(screen.getByTestId('pick-ci_rio_warmup')).getByRole('button', { name: /^Ten-minute warm-up/ }))
    // A collection counts as its drills.
    expect(start.textContent).toBe('Start · 4 drills')
    await user.click(start)
    await waitFor(() => expect(router.state.location.search).toMatch(/^\?mix=i\.it_rio_anchor\.\d+%2Cc\.ci_rio_warmup$/))

    expect(await screen.findByText('1 of 4')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Anchor triple'))
    // No timer: a drill ends when you tap Next.
    expect(screen.queryByTestId('drill-timer')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
    expect(screen.getByTestId('up-next').textContent).toContain('Walk-walk on the line')
    for (const title of ['Walk-walk on the line', 'Anchor triple', 'Sugar push stretch']) {
      await user.click(await screen.findByTestId('screen-start'))
      await user.click(await screen.findByRole('button', { name: 'Complete' }))
      await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain(title))
      // The circuit's drills say which circuit they are part of.
      expect(screen.getByTestId('player-where').textContent).toContain('Ten-minute warm-up')
    }
    expect(screen.queryByTestId('up-next')).toBeNull()
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete, and finish' }))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
    // Nothing asks how it felt any more.
    expect(screen.queryByTestId('rate-choices')).toBeNull()
    await waitFor(() => {
      const mine = Object.entries(client.db.sessions).filter(([k, x]) => k.startsWith('u_me/') && x.items.includes('it_rio_sugar'))
      expect(mine).toHaveLength(1)
      expect(mine[0][1].kind).toBe('circuit')
      expect(mine[0][1].items).toEqual(['it_rio_anchor', 'it_wren_walk', 'it_rio_sugar'])
    })
  })

  it('searches by name and tag, and unpicking takes it out', async () => {
    const user = userEvent.setup()
    renderApp('/train/practice', withOldVideo())
    const list = await screen.findByTestId('practice-list')
    // Drills and circuits only: a video saved before videos were removed isn't here.
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(4))
    expect(screen.queryByTestId('pick-it_old_video')).toBeNull()
    // No type chips: Type is a sort.
    expect(screen.queryByRole('button', { name: 'Collections' })).toBeNull()
    await user.type(screen.getByLabelText('Search by name or tag'), '#footwork')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid)).toEqual(expect.arrayContaining(['pick-it_wren_walk'])))
    await user.clear(screen.getByLabelText('Search by name or tag'))
    await user.type(screen.getByLabelText('Search by name or tag'), 'warm-up')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid)).toEqual(['pick-ci_rio_warmup']))
    const toggle = within(list).getByRole('button', { name: /^Ten-minute warm-up/ })
    await user.click(toggle)
    expect(screen.getByTestId('practice-start').textContent).toBe('Start · 3 drills')
    await user.click(toggle)
    expect((screen.getByTestId('practice-start') as HTMLButtonElement).disabled).toBe(true)
  })

  it('the old collections route is gone', async () => {
    for (const path of ['/train/circuits']) {
      const { unmount } = renderApp(path)
      expect(await screen.findByTestId('screen-not-found')).toBeTruthy()
      unmount()
    }
  })
})

describe('drill player and session done (S16–S18)', () => {
  it('session done plays your own move (twerk), not a stock pose', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.users.u_me.move = 'twerk'
    renderApp('/train/play?mode=log', client)
    await user.click(await screen.findByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 1 drill' }))
    const studio = await screen.findByTestId('done-studio')
    await waitFor(() => expect(studio.querySelector('[data-owner]')?.getAttribute('data-move')).toBe('twerk'))
  })
  it('logging practice is the same flow: pick what you did (no time asked), land on session done', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/train/play?mode=log')
    expect(await screen.findByTestId('log-source')).toBeTruthy()
    expect(screen.queryByText(/For how long/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 1 drill' }))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
    expect(screen.getByTestId('screen-session-done').textContent).toContain('That counts. Every day does.')
    expect(screen.getByRole('button', { name: 'Share my practice' })).toBeTruthy()
    await waitFor(() => expect(Object.values(client.db.sessions).some((s) => s.kind === 'log' && s.items.length === 1 && !!s.note)).toBe(true))
  })

  it('a collection plays every drill in order: where you are, what’s next, back and forward', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?circuit=ci_rio_warmup')
    expect(await screen.findByText('1 of 3')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Walk-walk on the line'))
    expect(screen.getByTestId('player-where').textContent).toBe('Drill 1 of 3 · Ten-minute warm-up')
    // No drill before the first: no back arrow at all.
    expect(screen.queryByRole('button', { name: 'Previous drill' })).toBeNull()
    await waitFor(() => expect(screen.getByTestId('up-next').textContent).toContain('Anchor triple'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete' }))
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Anchor triple'))
    await user.click(screen.getByRole('button', { name: 'Previous drill' }))
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Walk-walk on the line'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete' }))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete' }))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete, and finish' }))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
  })
})

describe('skipping a drill', () => {
  it('a skipped drill is left out: not logged, not counted, not rated; the collection is saved with the session', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/train/play?circuit=ci_rio_warmup')
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Walk-walk on the line'))
    await user.click(screen.getByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Anchor triple'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByRole('button', { name: 'Complete' }))
    await waitFor(() => expect(screen.getByTestId('player-skip').getAttribute('aria-label')).toBe('Skip, and finish'))
    await user.click(screen.getByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
    expect(screen.getByTestId('done-drills').textContent).toBe('1 drill')
    expect(within(await screen.findByTestId('rate-drills')).getAllByRole('group')).toHaveLength(1)
    await waitFor(() => {
      const mine = Object.entries(client.db.sessions).filter(([k]) => k.startsWith('u_me/')).map(([, x]) => x).at(-1)!
      expect(mine.items).toEqual(['it_rio_anchor'])
      expect(mine.circuits).toEqual(['ci_rio_warmup'])
    })
  })

  it('skipping every drill logs nothing', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/train/play?item=it_rio_sugar')
    const before = Object.keys(client.db.sessions).length
    await user.click(await screen.findByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/train/play'))
    expect(Object.keys(client.db.sessions)).toHaveLength(before)
  })
})

describe('library (S19)', () => {
  it('lists drills and collections together, marked apart; Add offers a drill, a collection or a bulk import', async () => {
    const user = userEvent.setup()
    renderApp('/library', withOldVideo())
    const list = await screen.findByRole('list', { name: 'Drills and collections' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(4))
    // Just drills and circuits: a video saved before videos were removed doesn't show.
    expect(screen.queryByTestId('lib-it_old_video')).toBeNull()
    expect(screen.queryByRole('button', { name: /Videos|Notes|Songs/ })).toBeNull()
    expect(screen.getByRole('link', { name: /^Ten-minute warm-up/ }).getAttribute('href')).toBe('/circuits/ci_rio_warmup')
    expect(screen.getByTestId('lib-ci_rio_warmup').dataset.kind).toBe('circuit')
    expect(screen.getByTestId('lib-ci_rio_warmup').className).toContain('lib-row-circuit')
    expect(screen.getByTestId('lib-it_rio_anchor').dataset.kind).toBe('item')
    expect(within(screen.getByTestId('lib-ci_rio_warmup')).getByText('Coll.')).toBeTruthy()
    expect(within(screen.getByTestId('lib-it_rio_anchor')).getByText('Drill')).toBeTruthy()
    // One Add beside search, and no row of type chips or tags.
    expect(screen.queryByRole('button', { name: /^All/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Collections' })).toBeNull()
    await user.click(screen.getByRole('button', { name: '+ Add' }))
    const menu = screen.getByRole('dialog', { name: 'Add to your library' })
    expect(within(menu).getByRole('link', { name: 'Drill' }).getAttribute('href')).toBe('/library/add?for=train')
    expect(within(menu).getByRole('link', { name: 'Collection' }).getAttribute('href')).toBe('/circuits/new')
    expect(within(menu).getByRole('link', { name: 'Bulk import' }).getAttribute('href')).toBe('/library/import')
    await user.click(within(menu).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    // No Edit buttons on the rows: a drill or collection is edited from its own page.
    expect(within(list).queryAllByRole('link', { name: /^Edit / })).toEqual([])
    expect(document.body.textContent).not.toMatch(/smart/i)
  })

  it('picks any number of tags, sorts by type either way round, and searches by name or tag', async () => {
    const user = userEvent.setup()
    renderApp('/library')
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(4))
    const titles = () => within(list).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)
    // Tags: things with any of those ticked.
    await user.click(screen.getByTestId('library-tags'))
    const menu = screen.getByRole('dialog', { name: 'Tags' })
    // The special tags come first, all five, even with none on anything; then yours.
    const names = within(menu).getAllByRole('checkbox').map((b) => b.textContent?.replace(/[✓\d]/g, ''))
    expect(names.slice(0, 5)).toEqual(['#frame', '#locomotion', '#timing', '#musicality', '#style'])
    expect(names.slice(5)).toContain('#anchor')
    await user.click(within(menu).getByRole('checkbox', { name: /#anchor/ }))
    await waitFor(() => expect(titles()).toEqual(['Anchor triple, 8 counts']))
    await user.click(within(menu).getByRole('checkbox', { name: /#connection/ }))
    await waitFor(() => expect(titles()).toHaveLength(2))
    expect(titles()).toEqual(expect.arrayContaining(['Anchor triple, 8 counts', 'Sugar push stretch']))
    await user.click(within(menu).getByRole('button', { name: 'Done' }))
    expect(screen.getByTestId('library-tags').textContent).toContain('2 tags')
    await user.click(screen.getByTestId('library-tags'))
    await user.click(within(screen.getByRole('dialog', { name: 'Tags' })).getByRole('button', { name: 'Clear' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Tags' })).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(titles()).toHaveLength(4))
    // Type: collections first; the arrow turns it round.
    await user.selectOptions(screen.getByTestId('sort-by'), 'type')
    expect(within(list).getAllByRole('listitem')[0].dataset.kind).toBe('circuit')
    await user.click(screen.getByTestId('sort-dir'))
    expect(screen.getByTestId('sort-dir').dataset.dir).toBe('desc')
    expect(within(list).getAllByRole('listitem').at(-1)?.dataset.kind).toBe('circuit')
    // A to Z starts from A.
    await user.selectOptions(screen.getByTestId('sort-by'), 'name')
    expect(screen.getByTestId('sort-dir').dataset.dir).toBe('asc')
    expect(titles()[0]).toBe('Anchor triple, 8 counts')
    const search = screen.getByLabelText('Search by name or tag')
    await user.type(search, 'stretch')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThanOrEqual(1))
    for (const li of within(list).getAllByRole('listitem')) expect(li.textContent?.toLowerCase()).toContain('stretch')
    await user.clear(search)
    await user.type(search, '#anchor')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid)).toContain('lib-it_rio_anchor'))
  })

  it('editing your own drill (from its page) changes it in place, tags too, and goes back to it', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const mine = await client.saveItem({ type: 'drill', url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', title: 'My sugar push', text: 'Compress on 3.', durationSec: 60, tags: ['basics'], inStudio: false, visibility: 'friends' })
    await client.saveToLibrary('item', mine.id, ['basics'])
    const { router } = renderApp('/library', client)
    await user.click(await screen.findByRole('link', { name: /^My sugar push/ }))
    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    const title = await screen.findByLabelText('Name')
    await user.clear(title)
    await user.type(title, 'Sugar push, slow')
    await user.click(screen.getByRole('button', { name: 'Remove tag basics' }))
    await user.type(screen.getByLabelText(/^Other tags/), 'compression{Enter}')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/c/${mine.id}`))
    expect(client.db.items[mine.id]).toMatchObject({ title: 'Sugar push, slow', tags: ['compression'] })
    expect(client.db.library[`u_me/${mine.id}`].tags).toEqual(['compression'])
  })

  it('someone else’s drill: tags alone stay on your entry; any other change makes your own copy', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library')
    await user.click(await screen.findByRole('link', { name: /^Walk-walk on the line/ }))
    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    expect(await screen.findByTestId('copy-note')).toBeTruthy()
    await user.type(screen.getByLabelText(/^Other tags/), 'styling{Enter}')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(client.db.library['u_me/it_wren_walk'].tags).toContain('styling')
    expect(client.db.items.it_wren_walk.tags).not.toContain('styling')

    await user.click(await screen.findByRole('link', { name: /^Anchor triple, 8 counts/ }))
    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    const title = await screen.findByLabelText('Name')
    await user.clear(title)
    await user.type(title, 'My anchor triple')
    await user.type(screen.getByLabelText(/^Link/), 'https://youtu.be/TESTVIDEO01')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(client.db.items.it_rio_anchor.title).toBe('Anchor triple, 8 counts')
    const [copyId, copy] = Object.entries(client.db.items).find(([, x]) => x.title === 'My anchor triple')!
    expect(copy.owner).toEqual({ kind: 'user', id: 'u_me' })
    expect(copy.inStudio).toBe(false)
    // Theirs stays too: the warm-up circuit in your library still uses it.
    expect(client.db.library['u_me/it_rio_anchor']).toBeTruthy()
    expect(client.db.library[`u_me/${copyId}`]).toBeTruthy()
    expect(await screen.findByRole('link', { name: /^My anchor triple/ })).toBeTruthy()
  })
})

describe('collection editor (S21)', () => {
  it('builds a collection of drills: tick several at once, reorder; it counts drills, not time; tags go on your entry', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/circuits/new')
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Morning triples')
    await user.click(screen.getByRole('button', { name: '+ Add drills' }))
    const pick = await screen.findByTestId('circuit-candidates')
    // Only drills can go in a circuit: the saved video isn't offered.
    await waitFor(() => expect(within(pick).getAllByRole('button')).toHaveLength(3))
    expect(within(pick).queryByRole('button', { name: /Stretch and anchor demo/ })).toBeNull()
    for (const title of ['Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch']) {
      await user.click(within(pick).getByRole('button', { name: new RegExp(title) }))
    }
    await user.click(screen.getByRole('button', { name: 'Add 3 drills' }))
    expect(screen.getByTestId('circuit-total').textContent).toBe('3 drills')
    expect(screen.queryByRole('button', { name: /seconds (more|less)/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Move Sugar push stretch up' }))
    expect(screen.getByTestId('step-2').textContent).toContain('Sugar push stretch')
    expect(screen.queryByRole('switch')).toBeNull()
    await user.type(screen.getByLabelText(/^Other tags/), 'warmup{Enter}')
    // Tags as on a drill: Discover's five to tap, then your own.
    await user.click(screen.getByTestId('circuit-key-tag-timing'))
    expect(screen.getByTestId('circuit-key-tag-timing').getAttribute('aria-pressed')).toBe('true')
    await user.type(screen.getByTestId('circuit-song-url'), 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')
    await user.click(screen.getByRole('button', { name: 'Save collection' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))

    const [id, c] = Object.entries(client.db.circuits).find(([, x]) => x.name === 'Morning triples')!
    // A new collection is yours alone until you make it public.
    expect(c.visibility).toBe('private')
    expect(c.published).toBe(false)
    expect(c.steps.map((s) => s.itemId)).toEqual(['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    expect(c.totalSec).toBe(c.steps.reduce((s, x) => s + x.seconds, 0))
    expect(client.db.library[`u_me/${id}`].tags).toEqual(['warmup', 'timing'])
    expect(c.song).toBe('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')
  })

  it('a collection with a song: practising it shows the song first, then Continue to the drills', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.circuits.ci_rio_warmup = { ...client.db.circuits.ci_rio_warmup, song: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' }
    renderApp('/train/play?circuit=ci_rio_warmup', client)
    const music = await screen.findByTestId('collection-music')
    expect(within(music).getByTestId('spotify-open').getAttribute('href')).toBe('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')
    expect(screen.queryByTestId('screen-start')).toBeNull()
    await user.click(screen.getByTestId('collection-continue'))
    expect(await screen.findByTestId('screen-start')).toBeTruthy()
    expect(screen.queryByTestId('collection-music')).toBeNull()
  })

  it('greys out Save until it has a name and a step', async () => {
    const user = userEvent.setup()
    renderApp('/circuits/new')
    const save = await screen.findByRole('button', { name: 'Save collection' })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'X')
    expect((save as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: '+ Add drills' }))
    await user.click(within(await screen.findByTestId('circuit-candidates')).getByRole('button', { name: /Sugar push stretch/ }))
    await user.click(screen.getByRole('button', { name: 'Add 1 drill' }))
    expect((screen.getByRole('button', { name: 'Save collection' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('edits your own collection in place: name, steps and order', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const mine = await client.saveCircuit({ name: 'Mine', published: false, steps: [{ itemId: 'it_rio_anchor', seconds: 60 }, { itemId: 'it_wren_walk', seconds: 60 }] })
    await client.saveToLibrary('circuit', mine.id)
    const { router } = renderApp('/library', client)
    await user.click(await screen.findByRole('link', { name: /^Mine/ }))
    await user.click(await screen.findByTestId('circuit-edit'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit collection' })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('step-1').textContent).toContain('Anchor triple'))
    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.type(name, 'Mine, longer')
    await user.click(screen.getByRole('button', { name: 'Move Walk-walk on the line up' }))
    await user.click(screen.getByRole('button', { name: 'Remove Anchor triple, 8 counts' }))
    await user.click(screen.getByRole('button', { name: '+ Add drills' }))
    await user.click(within(await screen.findByTestId('circuit-candidates')).getByRole('button', { name: /Sugar push stretch/ }))
    await user.click(screen.getByRole('button', { name: 'Add 1 drill' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/circuits/${mine.id}`))
    expect(client.db.circuits[mine.id]).toMatchObject({
      name: 'Mine, longer', published: false,
      steps: [{ itemId: 'it_wren_walk', seconds: 60 }, { itemId: 'it_rio_sugar', seconds: 90 }],
    })
  })

  it('someone else’s collection: a change saves your own copy in its place; theirs stays', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/circuits/new?edit=ci_rio_warmup')
    expect(await screen.findByTestId('copy-note')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('step-1').textContent).toContain('Walk-walk'))
    await user.click(screen.getByRole('button', { name: 'Remove Walk-walk on the line' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(client.db.circuits.ci_rio_warmup.steps).toHaveLength(3)
    const [id, copy] = Object.entries(client.db.circuits).find(([k, x]) => k !== 'ci_rio_warmup' && x.name === 'Ten-minute warm-up')!
    expect(copy.owner).toEqual({ kind: 'user', id: 'u_me' })
    expect(copy.steps.map((x) => x.itemId)).toEqual(['it_rio_anchor', 'it_rio_sugar'])
    expect(client.db.library['u_me/ci_rio_warmup']).toBeUndefined()
    expect(client.db.library[`u_me/${id}`]).toBeTruthy()
  })
})

describe('collections are collections of drills', () => {
  it('a collection’s page lists its drills in order, with how to do each, Start and Edit', async () => {
    const user = userEvent.setup()
    renderApp('/library')
    await user.click(await screen.findByRole('link', { name: /^Ten-minute warm-up/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ten-minute warm-up' })).toBeTruthy()
    expect(screen.getByTestId('circuit-summary').textContent).toMatch(/^3 drills( · |$)/)
    expect(screen.getByTestId('circuit-summary').textContent).not.toMatch(/min/)
    const drills = screen.getByTestId('circuit-drills')
    await waitFor(() => expect(within(drills).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(
      ['Walk-walk on the line', 'Anchor triple, 8 counts', 'Sugar push stretch'],
    ))
    expect(screen.getByTestId('circuit-start').getAttribute('href')).toBe('/train/play?circuit=ci_rio_warmup')
    expect(screen.getByTestId('circuit-edit').getAttribute('href')).toBe('/circuits/new?edit=ci_rio_warmup')
  })

  it('a collection in your library brings its drills: one alone gets them added', async () => {
    const client = createFakeClient()
    for (const k of Object.keys(client.db.library)) if (k.startsWith('u_me/')) delete client.db.library[k]
    await client.saveToLibrary('circuit', 'ci_rio_warmup')
    renderApp('/library', client)
    for (const id of ['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar']) {
      expect(await screen.findByTestId(`lib-${id}`)).toBeTruthy()
      expect(client.db.library[`u_me/${id}`]).toBeTruthy()
    }
  })

  it('a new drill can be made right in the collection, and goes into your library too', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/circuits/new')
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Fresh')
    await user.click(screen.getByRole('button', { name: '+ Add drills' }))
    await user.click(await screen.findByTestId('picker-new-drill'))
    const save = () => (screen.getByTestId('new-drill-save') as HTMLButtonElement).disabled
    expect(save()).toBe(true)
    await user.type(screen.getByRole('textbox', { name: 'Drill name' }), 'Sugar tuck prep')
    // No link is fine; one that isn't a web link isn't.
    expect(save()).toBe(false)
    await user.type(screen.getByTestId('new-drill-video'), 'not a link')
    expect(save()).toBe(true)
    await user.clear(screen.getByTestId('new-drill-video'))
    await user.click(screen.getByRole('button', { name: 'Make and add' }))
    await waitFor(() => expect(screen.getByTestId('step-1').textContent).toContain('Sugar tuck prep'))
    const [id, d] = Object.entries(client.db.items).find(([, x]) => x.title === 'Sugar tuck prep')!
    expect(d).toMatchObject({ type: 'drill', inStudio: false })
    expect(d).not.toHaveProperty('durationSec')
    expect(d).not.toHaveProperty('url')
    expect(client.db.library[`u_me/${id}`]).toBeTruthy()
  })
})

describe('quick tags', () => {
  it('Practice filters by any of the tags picked, each with its count', async () => {
    const user = userEvent.setup()
    renderApp('/train/practice')
    const list = await screen.findByTestId('practice-list')
    await waitFor(() => expect(within(list).getByText('Sugar push stretch')).toBeTruthy())
    await user.click(screen.getByTestId('library-tags'))
    const menu = screen.getByRole('dialog', { name: 'Tags' })
    const footwork = within(menu).getByRole('checkbox', { name: /#footwork/ })
    expect(footwork.textContent).toMatch(/^#footwork\d+$/)
    await user.click(footwork)
    await waitFor(() => expect(within(list).queryByText('Sugar push stretch')).toBeNull())
    expect(within(list).getByText('Anchor triple, 8 counts')).toBeTruthy()
    await user.click(footwork)
    await user.click(within(menu).getByRole('button', { name: 'Done' }))
    expect(within(list).getByText('Sugar push stretch')).toBeTruthy()
  })

})

describe('Train’s Saved collections', () => {
  it('Saved collection opens Practice with collections first; drills follow', async () => {
    const user = userEvent.setup()
    renderApp('/train')
    await waitFor(() => expect(screen.getByTestId('way-saved').getAttribute('href')).toBe('/train/practice?show=collections'))
    await user.click(screen.getByTestId('way-saved'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Saved practice' })).toBeTruthy()
    expect((screen.getByTestId('sort-by') as HTMLSelectElement).value).toBe('type')
    const list = screen.getByTestId('practice-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(1))
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0].className).toContain('lib-row-circuit')
    expect(rows.some((li) => li.className.includes('lib-row-item'))).toBe(true)
  })

})

describe('Quick practice: your one Quick practice drill, never in the library', () => {
  it('pick key tags and a goal; then rated like any drill; the goal and the tags with the practice, your note beside them', async () => {
    const user = userEvent.setup()
    const { router, client } = renderApp('/train')
    const libBefore = (await client.library()).length
    await user.click(await screen.findByTestId('start-practice'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/play'))
    expect(screen.queryByText('No instructions for this drill.')).toBeNull()
    await user.type(await screen.findByRole('textbox', { name: 'Goal' }), 'Keep my frame through the anchor')
    // The five key tags, to choose from.
    const group = screen.getByRole('group', { name: 'Working on' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['#frame', '#locomotion', '#timing', '#musicality', '#style'])
    await user.click(screen.getByTestId('quick-tag-timing'))
    await user.click(screen.getByTestId('quick-tag-frame'))
    expect(screen.getByTestId('quick-tag-frame').getAttribute('aria-pressed')).toBe('true')
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))

    // No "Keep this drill?": straight to the usual How did it feel?, pencil and all.
    await screen.findByTestId('screen-session-done')
    expect(screen.queryByText('Keep this drill?')).toBeNull()
    const id = 'quick_u_me'
    const row = await screen.findByTestId(`rate-${id}`)
    expect(row.textContent).toContain('Quick practice')
    expect(within(row).getByRole('button', { name: 'Hard' })).toBeTruthy()
    expect(screen.getByTestId(`note-open-${id}`)).toBeTruthy()

    expect(client.db.items[id]).toMatchObject({ title: 'Quick practice', type: 'drill', tags: ['frame', 'timing'], inStudio: false, visibility: 'private' })
    const sessions = await client.mySessions()
    expect(sessions[0]).toMatchObject({ kind: 'item', items: [id], tags: ['frame', 'timing'] })
    // The goal is the practice's, so a note you write after doesn't replace it.
    expect(sessions[0].note).toBe('Keep my frame through the anchor')
    expect(await client.drillNotes(id)).toEqual([])
    await user.click(screen.getByTestId(`note-open-${id}`))
    await user.type(within(row).getByRole('textbox'), 'Better on the 5')
    await user.click(within(row).getByRole('button', { name: 'Just right' }))
    await waitFor(async () => expect(await client.drillNotes(id)).toEqual([{ at: sessions[0].startedAt, text: 'Better on the 5' }]))
    expect((await client.mySessions())[0].note).toBe('Keep my frame through the anchor')
    // Not in your library.
    expect((await client.library()).length).toBe(libBefore)
    expect((await client.library()).some((l) => l.id === id)).toBe(false)
  })

  it('the same drill every time: its tags gather what you chose; no goal, no note', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?quick=1', client)
    await user.click(await screen.findByTestId('quick-tag-style'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    await screen.findByTestId('rate-quick_u_me')
    cleanup()
    renderApp('/train/play?quick=1', client)
    await user.click(await screen.findByTestId('quick-tag-timing'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    await screen.findByTestId('rate-quick_u_me')
    expect(Object.keys(client.db.items).filter((k) => k.startsWith('quick_'))).toEqual(['quick_u_me'])
    expect(client.db.items.quick_u_me.tags).toEqual(['style', 'timing'])
    const [last, first] = await client.mySessions()
    expect(first.tags).toEqual(['style'])
    expect(last.tags).toEqual(['timing'])
    expect(await client.drillNotes('quick_u_me')).toEqual([])
  })

  it('in History it’s Quick practice, with the tags you chose, and opens its own page: tags on each time; no share, edit or delete', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?quick=1', client)
    await user.click(await screen.findByTestId('quick-tag-musicality'))
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    await user.click(within(await screen.findByTestId('rate-quick_u_me')).getByRole('button', { name: 'Hard' }))
    cleanup()
    const { router } = renderApp('/ranks', client)
    const link = await screen.findByRole('link', { name: 'Quick practice' })
    const entry = link.closest('li')!
    expect(within(entry).getByLabelText('Working on').textContent).toBe('#musicality')
    await user.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/quick_u_me'))
    expect((await screen.findByTestId('content-title')).textContent).toBe('Quick practice')
    // Its tags are on each time, in its history, not at the top.
    expect(screen.queryByLabelText('Tags')).toBeNull()
    expect((await screen.findByTestId('history-mine-tags')).textContent).toBe('#musicality')
    expect(screen.queryByRole('link', { name: 'Share this drill' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull()
    expect(screen.queryByText(/Public/)).toBeNull()
    expect(screen.queryByText(/No video/)).toBeNull()
  })
})

describe('a practice finished but never rated', () => {
  it('says Not rated in History, and on the drill’s own history when there’s a note', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?quick=1', client)
    await user.type(await screen.findByRole('textbox', { name: 'Goal' }), 'Loose arms')
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    const row = await screen.findByTestId('rate-quick_u_me')
    // A note, but left without rating.
    await user.click(screen.getByTestId('note-open-quick_u_me'))
    await user.type(within(row).getByRole('textbox'), 'Shoulders crept up')
    await user.tab()
    await waitFor(async () => expect(await client.drillNotes('quick_u_me')).toHaveLength(1))
    cleanup()
    const { router } = renderApp('/ranks', client)
    const link = await screen.findByRole('link', { name: 'Quick practice' })
    await waitFor(() => expect(link.closest('li')!.textContent).toContain('Not rated'))
    // History: the goal only.
    expect(link.closest('li')!.textContent).toContain('Goal: Loose arms')
    expect(link.closest('li')!.textContent).not.toContain('Shoulders crept up')
    await user.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/quick_u_me'))
    const card = await screen.findByTestId('history-mine')
    expect(card.textContent).toContain('Not rated')
    // The drill's page: the goal and the note, both.
    expect(screen.getByTestId('history-mine-goal').textContent).toBe('Goal: Loose arms')
    expect(screen.getByTestId('history-mine-note').textContent).toBe('Notes: Shoulders crept up')
  })
})

describe('stars in the library', () => {
  it('a star (where Edit was) lists the drill or collection first, in the library and on Practice; tap again to unstar', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/library', client)
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(2))
    const order = () => within(screen.getByTestId('library-list')).getAllByRole('listitem').map((li) => li.dataset.testid)
    const last = order().at(-1)!
    const id = last.replace(/^lib-/, '')
    const star = screen.getByTestId(`star-${id}`)
    expect(star.getAttribute('aria-pressed')).toBe('false')
    expect(within(list).queryAllByRole('link', { name: /^Edit / })).toEqual([])
    await user.click(star)
    await waitFor(() => expect(order()[0]).toBe(last))
    expect(screen.getByTestId(`star-${id}`).getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(client.db.library[`u_me/${id}`].starred).toBe(true))
    // Whatever the sort, starred stays first.
    await user.selectOptions(screen.getByLabelText('Sort'), 'name')
    expect(order()[0]).toBe(last)
    await user.click(screen.getByTestId(`star-${id}`))
    await waitFor(() => expect(client.db.library[`u_me/${id}`].starred).toBeUndefined())
  })
})

describe('stars when picking what to practice', () => {
  it('Practice shows each star; a starred drill comes first and can be unstarred there', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    await client.starInLibrary('it_wren_walk', true)
    renderApp('/train/practice', client)
    const list = await screen.findByTestId('practice-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0].dataset.testid).toBe('pick-it_wren_walk'))
    const star = within(screen.getByTestId('pick-it_wren_walk')).getByTestId('star-it_wren_walk')
    expect(star.getAttribute('aria-pressed')).toBe('true')
    // Starring doesn't pick it.
    expect(within(screen.getByTestId('pick-it_wren_walk')).getAllByRole('button')[0].getAttribute('aria-pressed')).toBe('false')
    await user.click(star)
    await waitFor(() => expect(client.db.library['u_me/it_wren_walk'].starred).toBeUndefined())
  })
})
