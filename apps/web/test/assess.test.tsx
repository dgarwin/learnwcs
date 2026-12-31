// Drill ratings: easy, just right or hard after doing a drill; the latest
// rating and its date when choosing; sorting and filtering by both.
import { SEED, type AssessmentDoc } from '@8bit/shared'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryEntry } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { assessLine, daysAgo, drillUrgency, dueLine, recentLine, recentOf, recentsOf, shortDate, sortLibrary, suggestions, type Assessments } from '../src/features/library/assess.ts'
import { renderApp } from './render.tsx'

const NOW = new Date('2026-12-14T18:00:00.000Z')
const drill = (id: string, title: string, savedAt: string): LibraryEntry => ({
  kind: 'item', id, tags: [], savedAt,
  item: { ...SEED.items.it_rio_anchor, id, title },
})
const circuit: LibraryEntry = {
  kind: 'circuit', id: 'ci', tags: [], savedAt: '2026-12-10T00:00:00.000Z',
  circuit: { ...SEED.circuits.ci_rio_warmup, id: 'ci' },
}
const A = drill('a', 'Anchors', '2026-12-01T00:00:00.000Z')
const B = drill('b', 'Basics', '2026-12-03T00:00:00.000Z')
const C = drill('c', 'Connection', '2026-12-02T00:00:00.000Z')
const D = drill('d', 'Drops', '2026-12-04T00:00:00.000Z')
const ALL = [A, B, C, D, circuit]
const MAP: Assessments = {
  a: { rating: 'hard', at: '2026-12-13T19:00:00.000Z' }, // yesterday
  b: { rating: 'easy', at: '2026-11-20T19:00:00.000Z' }, // weeks ago
  c: { rating: 'right', at: '2026-12-10T19:00:00.000Z' }, // this week
  // d: never rated
}
const ids = (es: LibraryEntry[]) => es.map((e) => e.id)
const RECENTS = recentsOf(MAP, [])

describe('rating lines', () => {
  it('reads "Hard · Dec 13", with the year only when it is not this year', () => {
    expect(assessLine(MAP.a, NOW)).toBe('Hard · Dec 13')
    expect(assessLine({ rating: 'right', at: '2025-12-13T19:00:00.000Z' }, NOW)).toBe('Just right · Dec 13, 2025')
    expect(assessLine(undefined, NOW)).toBeNull()
    expect(shortDate('2026-01-02T19:00:00.000Z', NOW)).toBe('Jan 2')
  })
})

describe('the line on each row: latest difficulty and days since you did it', () => {
  it('today, yesterday, N days ago', () => {
    expect(daysAgo('2026-12-14T09:00:00.000Z', NOW)).toBe('today')
    expect(daysAgo('2026-12-13T12:00:00.000Z', NOW)).toBe('yesterday')
    expect(daysAgo('2026-12-04T12:00:00.000Z', NOW)).toBe('10 days ago')
  })
  it('"Hard · yesterday"; "Done 3 days ago" when never rated; nothing when never done', () => {
    expect(recentLine(RECENTS.a, NOW)).toBe('Hard · yesterday')
    expect(recentLine({ at: '2026-12-11T12:00:00.000Z' }, NOW)).toBe('Done 3 days ago')
    expect(recentLine(undefined, NOW)).toBeNull()
  })
  it('when you did it comes from your sessions too, later than the rating', () => {
    const r = recentsOf(MAP, [
      { startedAt: '2026-12-14T10:00:00.000Z', seconds: 600, items: ['b', 'd'] },
      { startedAt: '2026-11-01T10:00:00.000Z', seconds: 600, items: ['a'] },
    ])
    expect(r.b).toMatchObject({ rating: 'easy', ratedAt: '2026-11-20T19:00:00.000Z', at: '2026-12-14T10:10:00.000Z' })
    expect(r.d).toEqual({ at: '2026-12-14T10:10:00.000Z' })
    expect(r.a.at).toBe('2026-12-13T19:00:00.000Z')
  })
  it('a collection shows its drills’ latest rating and the last time any was done', () => {
    const [x, y] = SEED.circuits.ci_rio_warmup.steps.map((st) => st.itemId)
    const r = recentsOf(
      { [x]: { rating: 'easy', at: '2026-12-01T19:00:00.000Z' }, [y]: { rating: 'hard', at: '2026-12-05T19:00:00.000Z' } },
      [{ startedAt: '2026-12-12T10:00:00.000Z', seconds: 60, items: [x] }],
    )
    expect(recentOf(circuit, r)).toMatchObject({ rating: 'hard', at: '2026-12-12T10:01:00.000Z' })
    expect(recentLine(recentOf(circuit, r), NOW)).toBe('Hard · 2 days ago')
    expect(recentOf(circuit, {})).toBeUndefined()
  })
})

describe('sortLibrary', () => {
  it('newest saved, and by name', () => {
    expect(ids(sortLibrary(ALL, 'created', 'desc', RECENTS))).toEqual(['ci', 'd', 'b', 'c', 'a'])
    expect(ids(sortLibrary(ALL, 'name', 'asc', RECENTS))).toEqual(['a', 'b', 'c', 'd', 'ci'])
  })
  it('by when you did it: most recent first, or what has waited longest (never done first)', () => {
    expect(ids(sortLibrary(ALL, 'done', 'desc', RECENTS))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortLibrary(ALL, 'done', 'asc', RECENTS))).toEqual(['ci', 'd', 'b', 'c', 'a'])
  })
  it('by how it felt: hardest or easiest first, unrated after', () => {
    expect(ids(sortLibrary(ALL, 'difficulty', 'desc', RECENTS))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortLibrary(ALL, 'difficulty', 'asc', RECENTS))).toEqual(['b', 'c', 'a', 'ci', 'd'])
  })
  it('newest or oldest added; Z to A; by type, collections first or last', () => {
    expect(ids(sortLibrary(ALL, 'created', 'asc', RECENTS))).toEqual(['a', 'c', 'b', 'd', 'ci'])
    expect(ids(sortLibrary(ALL, 'name', 'desc', RECENTS))).toEqual(['ci', 'd', 'c', 'b', 'a'])
    expect(ids(sortLibrary(ALL, 'type', 'asc', RECENTS))[0]).toBe('ci')
    expect(ids(sortLibrary(ALL, 'type', 'desc', RECENTS)).at(-1)).toBe('ci')
  })
  it('starred first, whatever the sort', () => {
    const starred = ALL.map((e) => (e.id === 'a' ? { ...e, starred: true as const } : e))
    expect(ids(sortLibrary(starred, 'created', 'desc', RECENTS))[0]).toBe('a')
    expect(ids(sortLibrary(starred, 'name', 'desc', RECENTS))[0]).toBe('a')
  })
})

describe('rating on session done', () => {
  it('rates each drill of a logged collection once; the rating is saved with the session’s time', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?mode=log', client)
    const circuits = await screen.findByRole('radiogroup', { name: 'Your collections' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    const card = await screen.findByTestId('rate-drills')
    expect(within(card).getByRole('heading', { name: 'How did it feel?' })).toBeTruthy()
    const steps = [...new Set(SEED.circuits.ci_rio_warmup.steps.map((s) => s.itemId))]
    await waitFor(() => expect(within(card).getAllByRole('group')).toHaveLength(steps.length))
    // Nothing chosen yet, even for a drill rated last time.
    const anchor = within(card).getByRole('group', { name: 'How did Anchor triple, 8 counts feel?' })
    for (const b of within(anchor).getAllByRole('button')) expect(b.getAttribute('aria-pressed')).toBe('false')
    await user.click(within(anchor).getByRole('button', { name: 'Just right' }))
    await waitFor(() => expect(within(anchor).getByRole('button', { name: 'Just right' }).getAttribute('aria-pressed')).toBe('true'))
    const session = Object.values(client.db.sessions).at(-1)!
    expect(client.db.assessments['u_me/it_rio_anchor']).toMatchObject({ rating: 'right', at: session.startedAt })
    // The history keeps the rating from before (saved before histories existed) too.
    expect(client.db.assessments['u_me/it_rio_anchor'].history).toEqual([{ rating: 'hard', at: '2026-12-13T19:00:00.000Z' }, { rating: 'right', at: session.startedAt }])
    // Changing your mind replaces it.
    await user.click(within(anchor).getByRole('button', { name: 'Easy' }))
    await waitFor(() => expect(client.db.assessments['u_me/it_rio_anchor'].rating).toBe('easy'))
  })

  it('the pencil beside How did it feel? opens two lines for details, saved as this session’s note', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?mode=log', client)
    const circuits = await screen.findByRole('radiogroup', { name: 'Your collections' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    const card = await screen.findByTestId('rate-drills')
    const pencil = await within(card).findByRole('button', { name: 'Write a note about Anchor triple, 8 counts' })
    expect(pencil.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('note-it_rio_anchor')).toBeNull()
    await user.click(pencil)
    const box = screen.getByTestId('note-it_rio_anchor') as HTMLTextAreaElement
    expect(box.getAttribute('rows')).toBe('2')
    expect(document.activeElement).toBe(box)
    await user.type(box, 'Rushed the 6 again')
    await user.click(within(card).getByRole('heading', { name: 'How did it feel?' }))
    const session = Object.values(client.db.sessions).at(-1)!
    await waitFor(() => expect(client.db.drillNotes['u_me/it_rio_anchor'].notes.at(-1)).toEqual({ at: session.startedAt, text: 'Rushed the 6 again' }))
    // Last time's note stays; this session's is its own.
    expect(client.db.drillNotes['u_me/it_rio_anchor'].notes).toHaveLength(2)
    // Emptied, it's taken away.
    await user.clear(box)
    await user.tab()
    await waitFor(() => expect(client.db.drillNotes['u_me/it_rio_anchor'].notes).toHaveLength(1))
  })

  it('Done waits until every drill has a difficulty', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mode=log', createFakeClient())
    const circuits = await screen.findByRole('radiogroup', { name: 'Your collections' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    const card = await screen.findByTestId('rate-drills')
    await waitFor(() => expect(within(card).getAllByRole('group').length).toBeGreaterThan(1))
    const groups = within(card).getAllByRole('group')
    expect((await screen.findByTestId('done-locked')).textContent).toBe('Rate each drill to finish')
    expect(screen.queryByRole('link', { name: 'Done' })).toBeNull()
    for (const [i, g] of groups.entries()) {
      await user.click(within(g).getByRole('button', { name: 'Just right' }))
      if (i < groups.length - 1) await waitFor(() => expect(screen.getByTestId('done-locked').textContent).toMatch(/more drills? to finish/))
    }
    expect((await screen.findByRole('link', { name: 'Done' })).getAttribute('href')).toBe('/train')
  })

  it('when none of the session’s drills can be rated (deleted, or an old note), it says so', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    // A circuit whose only step is gone.
    client.db.circuits.ci_rio_warmup = { ...client.db.circuits.ci_rio_warmup, steps: [{ itemId: 'it_gone', seconds: 60 }] }
    renderApp('/train/play?mode=log', client)
    const circuits = await screen.findByRole('radiogroup', { name: 'Your collections' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    await screen.findByTestId('done-stats')
    await new Promise((r) => setTimeout(r, 300))
    expect(screen.queryByTestId('rate-drills')).toBeNull()
    expect((await screen.findByTestId('rate-none')).textContent).toContain('can’t be rated')
  })

  it('asks about a logged drill from your library even when it can’t be fetched on its own', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.item = async () => null
    renderApp('/train/play?mode=log', client)
    await user.click(await screen.findByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    const card = await screen.findByTestId('rate-drills')
    expect(within(card).getAllByRole('group')).toHaveLength(1)
  })

  it('a rating stays chosen when the drill already has a later session’s rating', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    // Done minutes from now (a session that started after this logged one's start).
    await client.assess('it_rio_anchor', 'easy', new Date(Date.now() + 10 * 60_000).toISOString())
    renderApp('/train/play?mode=log', client)
    await user.click(await screen.findByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    const rio = within(library).getAllByRole('radio').find((r) => /Anchor/i.test(r.textContent ?? ''))!
    await user.click(rio)
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    const card = await screen.findByTestId('rate-drills')
    const hard = within(card).getAllByRole('button', { name: /Hard/ })[0]
    await user.click(hard)
    await waitFor(() => expect(client.db.assessments['u_me/it_rio_anchor'].history?.some((h) => h.rating === 'hard')).toBe(true))
    await new Promise((r) => setTimeout(r, 50))
    expect(hard.getAttribute('aria-pressed')).toBe('true')
  })

  it('Back asks first: Cancel stays on the drill; Exit leaves, and nothing is logged', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const before = Object.keys(client.db.sessions).length
    renderApp('/train/play?circuit=ci_rio_warmup', client)
    await user.click(await screen.findByTestId('player-next'))
    const back = () => screen.getAllByRole('button').find((b) => b.classList.contains('back'))!
    await user.click(back())
    const ask = await screen.findByRole('alertdialog', { name: 'Are you sure you want to exit?' })
    expect(ask.textContent).toContain('All unsaved progress will be lost.')
    // Cancel is focused first, so a stray tap loses nothing.
    expect(document.activeElement).toBe(screen.getByTestId('confirm-cancel'))
    await user.click(screen.getByTestId('confirm-cancel'))
    expect(screen.queryByTestId('confirm')).toBeNull()
    expect(screen.getByTestId('screen-train-play')).toBeTruthy()

    await user.click(back())
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('confirm')).toBeNull()

    await user.click(back())
    await user.click(screen.getByTestId('confirm-ok'))
    await waitFor(() => expect(screen.queryByTestId('screen-train-play')).toBeNull())
    expect(Object.keys(client.db.sessions)).toHaveLength(before)
  })

  it('Skip asks first too, and quick practice has no Skip', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?circuit=ci_rio_warmup')
    await user.click(await screen.findByTestId('player-skip'))
    expect(await screen.findByRole('alertdialog', { name: 'Are you sure you want to skip?' })).toBeTruthy()
    await user.click(screen.getByTestId('confirm-cancel'))
    expect(screen.getByText('1 of 3', { exact: true })).toBeTruthy()
    await user.click(screen.getByTestId('player-skip'))
    await user.click(screen.getByTestId('confirm-ok'))
    expect(await screen.findByText('2 of 3', { exact: true })).toBeTruthy()

    cleanup()
    renderApp('/train/play?quick=1')
    await screen.findByTestId('player-next')
    expect(screen.queryByTestId('player-skip')).toBeNull()
  })

  it('logging in your own words has no drills to rate', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mode=log')
    await user.click(await screen.findByRole('button', { name: 'Other' }))
    await user.type(screen.getByTestId('log-note'), 'Social at Bop Night')
    await user.click(screen.getByRole('button', { name: /^Log/ }))
    await screen.findByTestId('screen-session-done')
    expect(screen.queryByTestId('rate-drills')).toBeNull()
  })
})

describe('Practice and the library show the last rating; sort by it or by when, filter by difficulty', () => {
  // The seed's "now": the rows count days back from it.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T18:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('Practice: each drill shows its difficulty and when; sort hardest first, or easiest', async () => {
    const user = userEvent.setup()
    renderApp('/train/practice')
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_anchor')).textContent).toBe('Hard · yesterday'))
    expect(screen.getByTestId('feel-it_wren_walk').textContent).toBe('Easy · 8 days ago')
    expect(screen.getByTestId('feel-it_rio_sugar').textContent).toBe('Not done yet')
    // The circuit takes its drills' latest: the anchor, hard, yesterday.
    expect(screen.getByTestId('feel-ci_rio_warmup').textContent).toBe('Hard · yesterday')
    const list = screen.getByTestId('practice-list')
    const drills = () => within(list).getAllByRole('listitem').map((li) => li.dataset.testid).filter((t) => t?.startsWith('pick-it_'))
    await user.selectOptions(screen.getByTestId('sort-by'), 'difficulty')
    await waitFor(() => expect(drills().slice(0, 2)).toEqual(['pick-it_rio_anchor', 'pick-it_wren_walk']))
    // Not rated stays last either way.
    expect(drills().at(-1)).toBe('pick-it_rio_sugar')
    await user.click(screen.getByTestId('sort-dir'))
    expect(drills().slice(0, 2)).toEqual(['pick-it_wren_walk', 'pick-it_rio_anchor'])
    expect(drills().at(-1)).toBe('pick-it_rio_sugar')
  })

  it('Tags and Sort, with its direction; no Difficulty or Done filter any more', async () => {
    renderApp('/train/practice')
    expect(await screen.findByLabelText('Sort')).toBeTruthy()
    expect(screen.getByTestId('library-tags')).toBeTruthy()
    expect(screen.getByTestId('sort-dir').dataset.dir).toBe('desc')
    expect(screen.queryByLabelText('Difficulty')).toBeNull()
    expect(screen.queryByLabelText('Done')).toBeNull()
    expect([...(screen.getByLabelText('Sort') as HTMLSelectElement).options].map((o) => o.text)).toEqual(['Created', 'Last done', 'Suggested', 'Difficulty', 'A to Z', 'Type'])
    expect((screen.getByLabelText('Sort') as HTMLSelectElement).value).toBe('suggested')
  })

  it('library: the same badges, and sorts by when you last did it either way round', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.assessments['u_me/it_rio_sugar'] = { rating: 'right', at: '2026-12-12T19:00:00.000Z' } satisfies AssessmentDoc
    renderApp('/library', client)
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_sugar')).textContent).toBe('Just right · 2 days ago'))
    const list = screen.getByTestId('library-list')
    await user.selectOptions(screen.getByTestId('sort-by'), 'done')
    const order = ['lib-ci_rio_warmup', 'lib-it_rio_anchor', 'lib-it_rio_sugar', 'lib-it_wren_walk']
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).slice(0, 4)).toEqual(order))
    // Ascending: done longest ago first.
    await user.click(screen.getByTestId('sort-dir'))
    expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).at(0)).toBe('lib-it_wren_walk')
  })
})

describe('suggested: spaced practice picks three to do now', () => {
  const recents = recentsOf(MAP, [])
  it('the most overdue first, then new ones; no drill next to a collection that has it', () => {
    // a: Hard yesterday, due today. b: Easy weeks ago, overdue. c: Just right 4 days ago, overdue. d: never done.
    const top = suggestions(ALL, recents, NOW)
    expect(top).toHaveLength(3)
    expect(top[0]).toBe('b')
    expect(new Set(top).size).toBe(3)
    const circuitDrills = new Set(circuit.circuit!.steps.map((s) => s.itemId))
    if (top.includes('ci')) expect(top.some((id) => circuitDrills.has(id))).toBe(false)
  })

  it('the Suggested sort puts the three first', () => {
    const top = suggestions(ALL, recents, NOW)
    expect(sortLibrary(ALL, 'suggested', 'desc', recents, NOW).slice(0, 3).map((e) => e.id)).toEqual(top)
  })

  it('urgency: overdue beats due beats not yet; never done is due now', () => {
    expect(drillUrgency(recents.b, NOW)).toBeGreaterThan(drillUrgency(recents.a, NOW))
    expect(drillUrgency(undefined, NOW)).toBe(0)
    expect(drillUrgency({ at: NOW.toISOString(), rating: 'easy', due: '2026-12-20T18:00:00.000Z', interval: 6 }, NOW)).toBeLessThan(0)
  })

  it('“Due” lines', () => {
    expect(dueLine('2026-12-14T10:00:00.000Z', NOW)).toBe('Due now')
    expect(dueLine('2026-12-15T10:00:00.000Z', NOW)).toBe('Due tomorrow')
    expect(dueLine('2026-12-19T10:00:00.000Z', NOW)).toBe('Due in 5 days')
  })

  it('Practice starts sorted by Suggested and marks three rows with a star', async () => {
    renderApp('/train/practice')
    await screen.findAllByTestId(/^pick-/)
    expect((screen.getByLabelText('Sort') as HTMLSelectElement).value).toBe('suggested')
    await waitFor(() => expect(screen.getAllByTestId(/^suggested-/)).toHaveLength(3))
  })
})

describe('practice history, yours and, if they share it, a friend’s', () => {
  it('your drill page lists every rating and when it’s next due', async () => {
    const client = createFakeClient()
    await client.assess('it_rio_anchor', 'right', '2026-12-14T17:00:00.000Z')
    renderApp('/c/it_rio_anchor', client)
    const card = await screen.findByTestId('history-mine')
    expect(within(card).getAllByRole('listitem')).toHaveLength(2)
    expect(within(card).getByTestId('history-mine-due').textContent).toMatch(/^Due /)
  })

  it('your notes show with your history, under the rating from that session; never a friend’s', async () => {
    const client = createFakeClient()
    await client.setDrillNote('it_wren_walk', '2026-12-10T10:00:00.000Z', 'Only a note, no rating')
    renderApp('/c/it_rio_anchor', client)
    const card = await screen.findByTestId('history-mine')
    const note = await within(card).findByTestId('history-mine-note')
    expect(note.textContent).toBe('Weight back on 5 felt better. Still rushing the 6.')
    expect(note.closest('li')!.textContent).toMatch(/^Hard/)
  })

  it('a drill with notes and no rating still shows them; many rows fold under Show all', async () => {
    const client = createFakeClient()
    for (let d = 1; d <= 10; d++) await client.setDrillNote('it_wren_walk', new Date(Date.UTC(2026, 10, d)).toISOString(), `Note ${d}`)
    delete client.db.assessments['u_me/it_wren_walk']
    const user = userEvent.setup()
    renderApp('/c/it_wren_walk', client)
    const card = await screen.findByTestId('history-mine')
    await waitFor(() => expect(within(card).getAllByRole('listitem')).toHaveLength(8))
    expect(within(card).getAllByTestId('history-mine-note')[0].textContent).toBe('Note 10')
    await user.click(within(card).getByTestId('history-mine-all'))
    expect(within(card).getAllByRole('listitem')).toHaveLength(10)
  })

  it('a friend who shares shows their history on their drill and studio', async () => {
    renderApp('/c/it_maya_stretch')
    const card = await screen.findByTestId('history-friend')
    expect(within(card).getByRole('heading').textContent).toMatch(/history/)
    expect(within(card).getAllByRole('listitem')).toHaveLength(2)
  })

  it('a friend who doesn’t share shows nothing', async () => {
    const client = createFakeClient()
    client.db.historyShare = {}
    renderApp('/c/it_maya_stretch', client)
    await screen.findByTestId('content-title')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('history-friend')).toBeNull()
  })

  it('sharing is off until you turn it on in Settings', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/settings', client)
    const sw = await screen.findByRole('switch', { name: 'Share my practice history with friends' })
    await waitFor(() => expect((sw as HTMLButtonElement).disabled).toBe(false))
    expect(sw.getAttribute('aria-checked')).toBe('false')
    await user.click(sw)
    await waitFor(() => expect(client.db.historyShare.u_me).toEqual({ shared: true }))
  })
})

describe('sessionFeel', () => {
  it('counts the ratings given at that session, easiest first', async () => {
    const { sessionFeel } = await import('../src/features/library/assess.ts')
    const { srs } = await import('@8bit/shared')
    const at = '2026-12-20T18:00:00.000Z'
    const later = '2026-12-22T18:00:00.000Z'
    const a = srs.withRating(srs.withRating(null, { rating: 'hard', at }), { rating: 'easy', at: later })
    const b = srs.withRating(null, { rating: 'hard', at })
    const c = srs.withRating(null, { rating: 'easy', at })
    expect(sessionFeel({ startedAt: at, items: ['a', 'b', 'c', 'a'] }, { a, b, c })).toEqual([{ rating: 'easy', n: 1 }, { rating: 'hard', n: 2 }])
    expect(sessionFeel({ startedAt: later, items: ['a', 'b'] }, { a, b })).toEqual([{ rating: 'easy', n: 1 }])
    expect(sessionFeel({ startedAt: '2026-01-01T00:00:00.000Z', items: ['a'] }, { a })).toEqual([])
  })
})
