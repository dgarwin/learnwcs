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
    expect(await screen.findByRole('textbox', { name: 'What do you want to practice?' })).toBeTruthy()
    await screen.findByTestId('smart-picks')
    // No filters: your three drills ticked, and one from Discover, not ticked.
    expect(shown()).toHaveLength(4)
    expect(ticked().sort()).toEqual([...LIBRARY].sort())
    const extra = shown().find((id) => !LIBRARY.includes(id))!
    expect(within(screen.getByTestId(`smart-pick-${extra}`)).getByText('New')).toBeTruthy()
    expect(screen.getByTestId('smart-start').textContent).toBe('OK, practice these 3')
    // One line, asking; 140 characters at most, counted near the end.
    expect(screen.getByTestId('smart-ask').getAttribute('placeholder')).toMatch(/^What do you want to practice\?\ne\.g\./)
    expect(screen.getByTestId('smart-ask').getAttribute('maxlength')).toBe('140')
    await user.type(screen.getByTestId('smart-ask'), 'anchor')
    expect(screen.queryByTestId('smart-count')).toBeNull()
    await user.type(screen.getByTestId('smart-ask'), 'x'.repeat(100))
    expect(screen.getByTestId('smart-count').textContent).toBe('106/140')
    // Nothing else to read: no Filters heading, no count of what's ticked, no Felt.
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

  it('what you write fills in the tags, the Library’s picker; the list follows; you can change them', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await screen.findByTestId('smart-picks')
    expect(screen.getByTestId('smart-fill').hasAttribute('disabled')).toBe(true)
    // Enter searches.
    await user.type(screen.getByTestId('smart-ask'), 'my anchor{Enter}')
    expect(screen.getByTestId('smart-fill').getAttribute('aria-label')).toBe('Fill in the filters')
    await waitFor(() => expect(screen.getByTestId('smart-tags').textContent).toContain('#anchor'))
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
    expect(tags.slice(0, 5)).toEqual(['#frame', '#movement', '#timing', '#musicality', '#style'])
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
    expect(screen.getByTestId('smart-start').textContent).toBe('OK, practice these 2')
    await user.click(screen.getByTestId(`smart-pick-${second}`))
    expect(screen.getByTestId('smart-start').textContent).toBe('OK, practice this drill')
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

  it('Settings > Smart practice: how many are ticked', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/settings')
    await user.click(await screen.findByTestId('settings-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/smart'))
    expect(screen.queryByTestId('smart-pref-from')).toBeNull()
    await user.selectOptions(screen.getByTestId('smart-pref-picks'), '1')
    expect(JSON.parse(localStorage.getItem(SMART_PREFS_KEY)!)).toEqual({ picks: 1 })
    await router.navigate('/train/smart')
    // One ticked, one more of yours, and one new.
    await screen.findByTestId('smart-picks')
    expect(ticked()).toHaveLength(1)
    expect(shown()).toHaveLength(3)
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

  it('lists your best few ticked and one more, and one new drill; short of them, new ones are ticked', () => {
    const lib = discoverDrills(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'].map((id) => item(id)), new Set())
    const disc = discoverDrills(['d1', 'd2', 'd3', 'd4'].map((id) => item(id)), new Set())
    const ids = (r: ReturnType<typeof smartList>) => r.shown.map((d) => d.id)
    expect(ids(smartList(lib, disc, 3, 0))).toEqual(['l1', 'l2', 'l3', 'l4', 'd1'])
    expect(smartList(lib, disc, 3, 0).ticked).toEqual(['l1', 'l2', 'l3'])
    expect(ids(smartList(lib, disc, 3, 1))).toEqual(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'd1', 'd2', 'd3'])
    expect(smartList(lib, disc, 3, 2).hasMore).toBe(false)
    // One of yours fits: two new ones ticked, nothing more listed.
    const short = smartList(lib.slice(0, 1), disc, 3, 0)
    expect(ids(short)).toEqual(['l1', 'd1', 'd2'])
    expect(short.ticked).toEqual(['l1', 'd1', 'd2'])
    expect(short.hasMore).toBe(true)
    expect(smartList([], [], 3, 0)).toEqual({ shown: [], ticked: [], hasMore: false })
  })

  it('the word match: tags sharing a word, and feel words', () => {
    const tags = ['anchor', 'sugar-push', 'timing', 'whip']
    expect(wordFilters('my anchors and sugar pushes I find hard', tags)).toEqual({ tags: ['anchor', 'sugar-push'], feel: ['hard'] })
    expect(wordFilters('something new for timing', tags)).toEqual({ tags: ['timing'], feel: ['new'] })
    expect(wordFilters('tango', tags)).toEqual({ tags: [], feel: [] })
    expect(cleanFilters({ tags: ['#Anchor', 'nope', 'anchor'], feel: ['easy', 'easy'] }, tags)).toEqual({ tags: ['anchor'], feel: ['easy'] })
  })
})
