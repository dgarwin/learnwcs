// Drill ratings: easy, just right or hard after doing a drill; the latest
// rating and its date when choosing; sorting and filtering by both.
import { SEED, type AssessmentDoc } from '@8bit/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryEntry } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { assessLine, daysAgo, filterByAssessment, recentLine, recentOf, recentsOf, shortDate, sortEntries, type Assessments } from '../src/features/library/assess.ts'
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
    expect(r.b).toEqual({ rating: 'easy', ratedAt: '2026-11-20T19:00:00.000Z', at: '2026-12-14T10:10:00.000Z' })
    expect(r.d).toEqual({ at: '2026-12-14T10:10:00.000Z' })
    expect(r.a.at).toBe('2026-12-13T19:00:00.000Z')
  })
  it('a circuit shows its drills’ latest rating and the last time any was done', () => {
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

describe('filterByAssessment', () => {
  it('any keeps everything, circuits too', () => {
    expect(ids(filterByAssessment(ALL, { feel: 'any' }, RECENTS))).toEqual(['a', 'b', 'c', 'd', 'ci'])
  })
  it('by difficulty, or not rated yet; a circuit by its drills', () => {
    expect(ids(filterByAssessment(ALL, { feel: 'hard' }, RECENTS))).toEqual(['a'])
    expect(ids(filterByAssessment(ALL, { feel: 'easy' }, RECENTS))).toEqual(['b'])
    expect(ids(filterByAssessment(ALL, { feel: 'right' }, RECENTS))).toEqual(['c'])
    expect(ids(filterByAssessment(ALL, { feel: 'unrated' }, RECENTS))).toEqual(['d', 'ci'])
  })
})

describe('sortEntries', () => {
  it('newest saved, and by name', () => {
    expect(ids(sortEntries(ALL, 'saved', RECENTS))).toEqual(['ci', 'd', 'b', 'c', 'a'])
    expect(ids(sortEntries(ALL, 'name', RECENTS))).toEqual(['a', 'b', 'c', 'd', 'ci'])
  })
  it('by when you did it: most recent first, or what has waited longest (never done first)', () => {
    expect(ids(sortEntries(ALL, 'recent', RECENTS))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortEntries(ALL, 'oldest', RECENTS))).toEqual(['ci', 'd', 'b', 'c', 'a'])
  })
  it('by how it felt: hardest or easiest first, unrated after', () => {
    expect(ids(sortEntries(ALL, 'hardest', RECENTS))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortEntries(ALL, 'easiest', RECENTS))).toEqual(['b', 'c', 'a', 'ci', 'd'])
  })
})

describe('rating on session done', () => {
  it('rates each drill of a logged circuit once; the rating is saved with the session’s time', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?mode=log&min=5', client)
    const circuits = await screen.findByRole('radiogroup', { name: 'Your circuits' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 5 minutes' }))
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
    expect(client.db.assessments['u_me/it_rio_anchor']).toEqual({ rating: 'right', at: session.startedAt })
    // Changing your mind replaces it.
    await user.click(within(anchor).getByRole('button', { name: 'Easy' }))
    await waitFor(() => expect(client.db.assessments['u_me/it_rio_anchor'].rating).toBe('easy'))
  })

  it('when none of the session’s drills can be rated (deleted, or an old note), it says so', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    // A circuit whose only step is gone.
    client.db.circuits.ci_rio_warmup = { ...client.db.circuits.ci_rio_warmup, steps: [{ itemId: 'it_gone', seconds: 60 }] }
    renderApp('/train/play?mode=log&min=5', client)
    const circuits = await screen.findByRole('radiogroup', { name: 'Your circuits' })
    await user.click(within(circuits).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 5 minutes' }))
    await screen.findByTestId('done-stats')
    await new Promise((r) => setTimeout(r, 300))
    expect(screen.queryByTestId('rate-drills')).toBeNull()
    expect((await screen.findByTestId('rate-none')).textContent).toContain('can’t be rated')
  })

  it('asks about a logged drill from your library even when it can’t be fetched on its own', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.item = async () => null
    renderApp('/train/play?mode=log&min=5', client)
    await user.click(await screen.findByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 5 minutes' }))
    const card = await screen.findByTestId('rate-drills')
    expect(within(card).getAllByRole('group')).toHaveLength(1)
  })

  it('stopping a circuit early still asks how all its drills felt', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/train/play?circuit=ci_rio_warmup', client)
    await screen.findByTestId('player-next')
    await new Promise((r) => setTimeout(r, 1100))
    // Stop on the first drill with the back button, long before Finish.
    await user.click(screen.getAllByRole('button').find((b) => b.classList.contains('back'))!)
    const card = await screen.findByTestId('rate-drills', {}, { timeout: 3000 })
    const steps = [...new Set(SEED.circuits.ci_rio_warmup.steps.map((s) => s.itemId))]
    await waitFor(() => expect(within(card).getAllByRole('group')).toHaveLength(steps.length))
    // The drill you were on counts as done.
    await waitFor(() => expect(Object.values(client.db.sessions).at(-1)!.items).toEqual([steps[0]]))
  })

  it('logging in your own words has no drills to rate', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mode=log&min=5')
    await user.click(await screen.findByRole('button', { name: 'Other' }))
    await user.type(screen.getByTestId('log-note'), 'Social at Bop Night')
    await user.click(screen.getByRole('button', { name: 'Log 5 minutes' }))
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

  it('Practice: each drill shows its difficulty and when; filter by difficulty, sort hardest first', async () => {
    const user = userEvent.setup()
    renderApp('/train/practice')
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_anchor')).textContent).toBe('Hard · yesterday'))
    expect(screen.getByTestId('feel-it_wren_walk').textContent).toBe('Easy · 8 days ago')
    expect(screen.getByTestId('feel-it_rio_sugar').textContent).toBe('Not done yet')
    // The circuit takes its drills' latest: the anchor, hard, yesterday.
    expect(screen.getByTestId('feel-ci_rio_warmup').textContent).toBe('Hard · yesterday')
    const list = screen.getByTestId('practice-list')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'hard')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid)).toEqual(['pick-ci_rio_warmup', 'pick-it_rio_anchor']))
    await user.selectOptions(screen.getByTestId('filter-feel'), 'any')
    await user.selectOptions(screen.getByTestId('sort-by'), 'hardest')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).filter((t) => t?.startsWith('pick-it_')).slice(0, 2)).toEqual(['pick-it_rio_anchor', 'pick-it_wren_walk']))
  })

  it('the Difficulty filter and the Sort, and no Done filter any more', async () => {
    renderApp('/train/practice')
    expect(await screen.findByLabelText('Difficulty')).toBeTruthy()
    expect(screen.getByLabelText('Sort')).toBeTruthy()
    expect(screen.queryByLabelText('Felt')).toBeNull()
    expect(screen.queryByLabelText('Done')).toBeNull()
    expect(screen.queryByTestId('filter-when')).toBeNull()
    expect([...(screen.getByLabelText('Sort') as HTMLSelectElement).options].map((o) => o.text)).toEqual(['Newest added', 'Done recently', 'Done longest ago', 'Hardest', 'Easiest', 'A to Z'])
  })

  it('library: the same badges, filters and sort', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.assessments['u_me/it_rio_sugar'] = { rating: 'right', at: '2026-12-12T19:00:00.000Z' } satisfies AssessmentDoc
    renderApp('/library', client)
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_sugar')).textContent).toBe('Just right · 2 days ago'))
    const list = screen.getByTestId('library-list')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'unrated')
    await waitFor(() => expect(within(list).queryAllByRole('listitem')).toHaveLength(0))
    expect(screen.getByTestId('library-empty').textContent).toContain('Nothing matches')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'any')
    await user.selectOptions(screen.getByTestId('sort-by'), 'recent')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).slice(0, 4)).toEqual(['lib-ci_rio_warmup', 'lib-it_rio_anchor', 'lib-it_rio_sugar', 'lib-it_wren_walk']))
  })
})
