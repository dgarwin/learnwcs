// Drill ratings: easy, just right or hard after doing a drill; the latest
// rating and its date when choosing; sorting and filtering by both.
import { SEED, type AssessmentDoc } from '@8bit/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { LibraryEntry } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { assessLine, filterByAssessment, shortDate, sortEntries, type Assessments } from '../src/features/library/assess.ts'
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

describe('rating lines', () => {
  it('reads "Hard · Dec 13", with the year only when it is not this year', () => {
    expect(assessLine(MAP.a, NOW)).toBe('Hard · Dec 13')
    expect(assessLine({ rating: 'right', at: '2025-12-13T19:00:00.000Z' }, NOW)).toBe('Just right · Dec 13, 2025')
    expect(assessLine(undefined, NOW)).toBeNull()
    expect(shortDate('2026-01-02T19:00:00.000Z', NOW)).toBe('Jan 2')
  })
})

describe('filterByAssessment', () => {
  it('any keeps everything, circuits too', () => {
    expect(ids(filterByAssessment(ALL, { feel: 'any' }, MAP))).toEqual(['a', 'b', 'c', 'd', 'ci'])
  })
  it('by difficulty, or not rated yet; circuits drop out', () => {
    expect(ids(filterByAssessment(ALL, { feel: 'hard' }, MAP))).toEqual(['a'])
    expect(ids(filterByAssessment(ALL, { feel: 'easy' }, MAP))).toEqual(['b'])
    expect(ids(filterByAssessment(ALL, { feel: 'right' }, MAP))).toEqual(['c'])
    expect(ids(filterByAssessment(ALL, { feel: 'unrated' }, MAP))).toEqual(['d'])
  })
})

describe('sortEntries', () => {
  it('newest saved, and by name', () => {
    expect(ids(sortEntries(ALL, 'saved', MAP))).toEqual(['ci', 'd', 'b', 'c', 'a'])
    expect(ids(sortEntries(ALL, 'name', MAP))).toEqual(['a', 'b', 'c', 'd', 'ci'])
  })
  it('by when you did it: most recent first, or what has waited longest (never first), circuits last', () => {
    expect(ids(sortEntries(ALL, 'recent', MAP))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortEntries(ALL, 'oldest', MAP))).toEqual(['d', 'b', 'c', 'a', 'ci'])
  })
  it('by how it felt: hardest or easiest first, unrated after', () => {
    expect(ids(sortEntries(ALL, 'hardest', MAP))).toEqual(['a', 'c', 'b', 'ci', 'd'])
    expect(ids(sortEntries(ALL, 'easiest', MAP))).toEqual(['b', 'c', 'a', 'ci', 'd'])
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

  it('no card when none of the session’s drills can be rated (deleted, or an old note)', async () => {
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
  it('Practice: each drill shows its difficulty and when; filter by difficulty, sort hardest first', async () => {
    const user = userEvent.setup()
    renderApp('/train/practice')
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_anchor')).textContent).toBe('Hard · Dec 13'))
    expect(screen.getByTestId('feel-it_wren_walk').textContent).toBe('Easy · Dec 6')
    expect(screen.getByTestId('feel-it_rio_sugar').textContent).toBe('Not rated yet')
    expect(screen.queryByTestId('feel-ci_rio_warmup')).toBeNull()
    const list = screen.getByTestId('practice-list')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'hard')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid)).toEqual(['pick-it_rio_anchor']))
    await user.selectOptions(screen.getByTestId('filter-feel'), 'any')
    await user.selectOptions(screen.getByTestId('sort-by'), 'hardest')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).slice(0, 2)).toEqual(['pick-it_rio_anchor', 'pick-it_wren_walk']))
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
    await waitFor(async () => expect((await screen.findByTestId('feel-it_rio_sugar')).textContent).toBe('Just right · Dec 12'))
    const list = screen.getByTestId('library-list')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'unrated')
    await waitFor(() => expect(within(list).queryAllByRole('listitem')).toHaveLength(0))
    expect(screen.getByTestId('library-empty').textContent).toContain('Nothing matches')
    await user.selectOptions(screen.getByTestId('filter-feel'), 'any')
    await user.selectOptions(screen.getByTestId('sort-by'), 'recent')
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.testid).slice(0, 3)).toEqual(['lib-it_rio_anchor', 'lib-it_rio_sugar', 'lib-it_wren_walk']))
  })
})
