// Smart practice: one screen; what you write fills in the filters (the word
// match stands in for the model in the fake), the Library's, which you can
// always set yourself; your best drills ticked, one more, and one new; Show
// more; OK starts them. Picks are kept; skips rank a drill lower.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanFilters, skipWeight, wordFilters } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { fits, likelihood, ranked, smartList, discoverDrills } from '../src/features/training/smartPick.ts'
import { SMART_PREFS_KEY } from '../src/features/training/smartPrefs.ts'
import { renderApp } from './render.tsx'

const shown = () => within(screen.getByTestId('smart-picks')).getAllByRole('checkbox').map((b) => b.dataset.testid!.replace('smart-pick-', ''))
const ticked = () => within(screen.getByTestId('smart-picks')).getAllByRole('checkbox').filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.testid!.replace('smart-pick-', ''))

afterEach(() => localStorage.removeItem(SMART_PREFS_KEY))

const LIBRARY = ['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk']
const pickTags = async (user: ReturnType<typeof userEvent.setup>, field: 'smart-tags', values: string[]) => {
  await user.click(screen.getByTestId(field))
  for (const v of values) await user.click(screen.getByTestId(`${field}-${v}`))
  await user.click(screen.getByTestId(`${field}-done`))
}

describe('Smart practice', () => {
  it('is first on Train and opens straight to one screen: your library’s best three ticked, and a new drill to swap in', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByTestId('way-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/smart'))
    await screen.findByTestId('smart-picks')
    // No filters: your three drills ticked, and one from Discover, not ticked.
    expect(shown()).toHaveLength(4)
    expect(ticked().sort()).toEqual([...LIBRARY].sort())
    const extra = shown().find((id) => !LIBRARY.includes(id))!
    expect(within(screen.getByTestId(`smart-pick-${extra}`)).getByText('New')).toBeTruthy()
    expect(screen.getByTestId('smart-start').textContent).toBe('Start practice')
    // No box to type in for now: just the tags. Nothing else to read: no Filters heading, no count of what's ticked, no Felt.
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText('Filters')).toBeNull()
    expect(screen.queryByText(/ticked/)).toBeNull()
    expect(screen.queryByTestId('smart-feel')).toBeNull()
  })

  it('Show more adds up to two more of each, until there are no more', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    await user.click(screen.getByTestId('smart-more'))
    // The other two Discover drills; your library had no more.
    expect(shown()).toHaveLength(6)
    expect(ticked()).toHaveLength(3)
    expect(screen.queryByTestId('smart-more')).toBeNull()
  })

  it('tags, the Library’s picker, narrow the list; you can change them', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    await pickTags(user, 'smart-tags', ['anchor'])
    expect(screen.getByTestId('smart-tags').textContent).toContain('#anchor')
    // One of yours has it: Discover's two fill the ticked places.
    expect(shown()).toEqual(['it_rio_anchor', 'it_maya_stretch', 'it_maya_bop'])
    expect(ticked()).toHaveLength(3)
    // By hand: add #connection.
    await pickTags(user, 'smart-tags', ['connection'])
    expect(screen.getByTestId('smart-tags').textContent).toContain('2 tags')
    expect(shown().slice(0, 2).sort()).toEqual(['it_rio_anchor', 'it_rio_sugar'])
    expect(shown()).toHaveLength(3)
    await user.click(screen.getByTestId('smart-tags'))
    await user.click(screen.getByTestId('smart-tags-clear'))
    await user.click(screen.getByTestId('smart-tags-done'))
    expect(shown()).toHaveLength(4)
  })

  it('short of three in your library, Discover’s best fill the ticked places', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    // #timing: none of yours, one on Discover; #frame: one more there.
    await pickTags(user, 'smart-tags', ['timing', 'frame', 'connection'])
    expect(shown()).toHaveLength(3)
    expect(ticked()).toHaveLength(3)
    expect(shown()[0]).toBe('it_rio_sugar')
    expect(screen.queryByTestId('smart-more')).toBeNull()
  })

  it('the special tags come first among the tag filters, always', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    await user.click(screen.getByTestId('smart-tags'))
    const tags = within(screen.getByTestId('smart-tags-menu')).getAllByRole('checkbox').map((b) => b.querySelector('.grow')!.textContent)
    expect(tags.slice(0, 5)).toEqual(['#frame', '#locomotion', '#timing', '#musicality', '#style'])
    expect(tags).toContain('#anchor')
  })

  it('untick and tick; OK records the filters and the drills, then plays them', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const { router } = renderApp('/train/smart', client)
    await screen.findByTestId('smart-picks')
    const [first, second] = ticked()
    await user.click(screen.getByTestId(`smart-pick-${first}`))
    expect(ticked()).not.toContain(first)
    expect(screen.getByTestId('smart-start').textContent).toBe('Start practice')
    await user.click(screen.getByTestId(`smart-pick-${second}`))
    expect(screen.getByTestId('smart-start').textContent).toBe('Start practice')
    await user.click(screen.getByTestId('smart-start'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/play'))
    const q = new URLSearchParams(router.state.location.search)
    expect(q.get('mix')!.split(',')).toHaveLength(1)
    expect(q.get('smart')).toMatch(/^pick_/)
  })

  it('says so when nothing fits', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    await pickTags(user, 'smart-tags', ['musicality'])
    expect((await screen.findByTestId('smart-none')).textContent).toContain('No drills fit these filters.')
  })

  it('the gear beside the tags goes straight to Settings > Smart practice, and back', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    expect(screen.getByTestId('smart-settings').getAttribute('aria-label')).toBe('Smart practice settings')
    await user.click(screen.getByTestId('smart-settings'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/smart'))
    await user.click(screen.getByRole('link', { name: /back/i }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/smart'))
  })

  it('Settings > Smart practice: how many are ticked', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/settings')
    await user.click(await screen.findByTestId('settings-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/smart'))
    // Four settings, their defaults, and no text to explain them.
    const value = (t: string) => (screen.getByTestId(t) as HTMLSelectElement).value
    expect([value('smart-pref-library'), value('smart-pref-discover'), value('smart-pref-difficulty'), value('smart-pref-age')]).toEqual(['4', '1', 'right', 'month'])
    expect(screen.getByTestId('screen-settings-smart').querySelector('small')).toBeNull()
    await user.selectOptions(screen.getByTestId('smart-pref-library'), '1')
    await user.selectOptions(screen.getByTestId('smart-pref-discover'), '3')
    await user.selectOptions(screen.getByTestId('smart-pref-difficulty'), 'hard')
    await user.selectOptions(screen.getByTestId('smart-pref-age'), 'older')
    expect(JSON.parse(localStorage.getItem(SMART_PREFS_KEY)!)).toEqual({ library: 1, discover: 3, difficulty: 'hard', age: 'older' })
    await router.navigate('/train/smart')
    // One of yours (the hard one first), ticked; Discover's best two fill the other ticked places, and one more.
    await screen.findByTestId('smart-picks')
    expect(shown()).toHaveLength(4)
    expect(shown()[0]).toBe('it_rio_anchor')
    expect(ticked()).toHaveLength(3)
  })

  it('a skip in a Smart session is kept, against that pick', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const { pickId } = await client.smartPick({ mode: 'start', source: 'library', filters: { tags: [], feel: [] }, shown: 2, given: [{ id: 'it_rio_anchor', title: 'Anchor triple, 8 counts', from: 'library' }, { id: 'it_rio_sugar', title: 'Sugar push stretch', from: 'library' }] })
    renderApp(`/train/play?mix=${encodeURIComponent('i.it_rio_anchor.60,i.it_rio_sugar.60')}&smart=${pickId}`, client)
    await user.click(await screen.findByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    await waitFor(async () => expect(await client.smartSkips()).toEqual({ it_rio_anchor: 1 }))
  })

  it('a skip outside Smart practice is not', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp(`/train/play?mix=${encodeURIComponent('i.it_rio_anchor.60,i.it_rio_sugar.60')}`, client)
    await user.click(await screen.findByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    expect(await screen.findByText('2 of 2', { exact: true })).toBeTruthy()
    expect(await client.smartSkips()).toEqual({})
  })
})

describe('Smart practice picking', () => {
  const item = (id: string, tags: string[] = []) => ({ id, title: id, tags }) as never
  const pool = discoverDrills([item('a', ['Timing', 'anchor']), item('b', ['frame']), item('c')], new Set())

  it('each skip halves how high a drill ranks', () => {
    expect([0, 1, 2].map(skipWeight)).toEqual([1, 0.5, 0.25])
    expect(likelihood(0, 0)).toBeGreaterThan(likelihood(1, 0))
    expect(likelihood(0, 2)).toBeLessThan(likelihood(1, 0))
    expect(ranked(pool, { tags: [], feel: [] }, {}, {}).map((d) => d.id)).toEqual(['a', 'b', 'c'])
    expect(ranked(pool, { tags: [], feel: [] }, {}, { a: 3 }).map((d) => d.id)).toEqual(['b', 'c', 'a'])
  })

  it('filters: any of the tags (case and # aside), any of the feels; none means any', () => {
    expect(fits(pool[0], { tags: ['#TIMING'], feel: [] }, {})).toBe(true)
    expect(fits(pool[1], { tags: ['timing'], feel: [] }, {})).toBe(false)
    expect(fits(pool[2], { tags: [], feel: ['new'] }, {})).toBe(true)
    expect(fits(pool[2], { tags: [], feel: ['hard'] }, { c: { rating: 'hard', at: '2026-01-01T00:00:00.000Z' } })).toBe(true)
  })

  it('lists as many as set from each place, three ticked; short of them in your library, new ones are ticked', () => {
    const lib = discoverDrills(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'].map((id) => item(id)), new Set())
    const disc = discoverDrills(['d1', 'd2', 'd3', 'd4'].map((id) => item(id)), new Set())
    const ids = (r: ReturnType<typeof smartList>) => r.shown.map((d) => d.id)
    const DEFAULT = { library: 4, discover: 1 }
    expect(ids(smartList(lib, disc, DEFAULT, 0))).toEqual(['l1', 'l2', 'l3', 'l4', 'd1'])
    expect(smartList(lib, disc, DEFAULT, 0).ticked).toEqual(['l1', 'l2', 'l3'])
    expect(ids(smartList(lib, disc, DEFAULT, 1))).toEqual(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'd1', 'd2', 'd3'])
    expect(smartList(lib, disc, DEFAULT, 2).hasMore).toBe(false)
    expect(ids(smartList(lib, disc, { library: 2, discover: 0 }, 0))).toEqual(['l1', 'l2'])
    // Discover set to none: none from it, even to fill in the ticked places.
    const none = smartList(lib.slice(0, 1), disc, { library: 1, discover: 0 }, 0)
    expect(ids(none)).toEqual(['l1'])
    expect(none.ticked).toEqual(['l1'])
    // One of yours fits: two new ones ticked, nothing more listed.
    const short = smartList(lib.slice(0, 1), disc, DEFAULT, 0)
    expect(ids(short)).toEqual(['l1', 'd1', 'd2'])
    expect(short.ticked).toEqual(['l1', 'd1', 'd2'])
    expect(short.hasMore).toBe(true)
    expect(smartList([], [], DEFAULT, 0)).toEqual({ shown: [], ticked: [], hasMore: false })
  })

  it('the preferred difficulty, and done this month or not, each lift a drill', () => {
    const now = new Date('2026-12-31T12:00:00.000Z')
    const rated = {
      a: { rating: 'hard' as const, at: '2026-10-15T10:00:00.000Z' },
      b: { rating: 'right' as const, at: '2026-12-29T10:00:00.000Z' },
      c: { rating: 'right' as const, at: '2026-10-01T10:00:00.000Z' },
    }
    const order = (prefer?: { difficulty: 'easy' | 'right' | 'hard'; age: 'month' | 'older' }) =>
      ranked(pool, { tags: [], feel: [] }, rated, {}, [], now, prefer).map((d) => d.id)
    expect(order()).toEqual(['a', 'b', 'c'])
    // Just right, done this month: b meets both, c one.
    expect(order({ difficulty: 'right', age: 'month' })).toEqual(['b', 'a', 'c'])
    // Just right, not done this month: c meets both, and passes b.
    expect(order({ difficulty: 'right', age: 'older' })).toEqual(['a', 'c', 'b'])
  })

  it('the word match: tags sharing a word, and feel words', () => {
    const tags = ['anchor', 'sugar-push', 'timing', 'whip']
    expect(wordFilters('my anchors and sugar pushes I find hard', tags)).toEqual({ tags: ['anchor', 'sugar-push'], feel: ['hard'] })
    expect(wordFilters('something new for timing', tags)).toEqual({ tags: ['timing'], feel: ['new'] })
    expect(wordFilters('tango', tags)).toEqual({ tags: [], feel: [] })
    expect(cleanFilters({ tags: ['#Anchor', 'nope', 'anchor'], feel: ['easy', 'easy'] }, tags)).toEqual({ tags: ['anchor'], feel: ['easy'] })
  })
})
