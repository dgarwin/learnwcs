// Smart practice: library or new drills; what you write fills in the filters
// (the word match stands in for the model in the fake), which you can always
// set yourself; the drills that fit are listed best first with the top ones
// ticked, and OK starts them. Picks are kept; skips rank a drill lower.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanFilters, skipWeight, wordFilters } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { fits, likelihood, ranked, tagOptions, discoverDrills } from '../src/features/training/smartPick.ts'
import { SMART_PREFS_KEY } from '../src/features/training/smartPrefs.ts'
import { renderApp } from './render.tsx'

const shown = () => within(screen.getByTestId('smart-picks')).getAllByRole('checkbox').map((b) => b.dataset.testid!.replace('smart-pick-', ''))
const ticked = () => within(screen.getByTestId('smart-picks')).getAllByRole('checkbox').filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.testid!.replace('smart-pick-', ''))

afterEach(() => localStorage.removeItem(SMART_PREFS_KEY))

describe('Smart practice', () => {
  it('is first on Train, asks which drills, then lists them all with the top three ticked', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByTestId('way-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/smart'))
    expect(await screen.findByText('Which drills?')).toBeTruthy()
    await user.click(screen.getByTestId('smart-library'))
    expect(screen.getByText('What do you want to practice?')).toBeTruthy()
    // No filters: everything in your library, best first, three ticked.
    expect(shown()).toHaveLength(3)
    expect(ticked()).toHaveLength(3)
    expect(screen.getByTestId('smart-start').textContent).toBe('OK, practice these 3')
    // 140 characters at most, counted.
    expect(screen.getByTestId('smart-ask').getAttribute('maxlength')).toBe('140')
    await user.type(screen.getByTestId('smart-ask'), 'anchor')
    expect(screen.getByTestId('smart-count').textContent).toBe('6/140')
    await user.click(screen.getByTestId('smart-change'))
    expect(screen.getByText('Which drills?')).toBeTruthy()
  })

  it('what you write fills in the filters; the list follows; you can change them', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-library'))
    expect(screen.getByTestId('smart-fill').hasAttribute('disabled')).toBe(true)
    await user.type(screen.getByTestId('smart-ask'), 'my anchor')
    await user.click(screen.getByTestId('smart-fill'))
    await waitFor(() => expect(screen.getByTestId('smart-tag-anchor').getAttribute('aria-pressed')).toBe('true'))
    expect(shown()).toEqual(['it_rio_anchor'])
    expect(screen.getByTestId('smart-why').textContent).toBe('Filled in from what you wrote.')
    // By hand: add #connection, then a feel.
    await user.click(screen.getByTestId('smart-tag-connection'))
    expect(shown().sort()).toEqual(['it_rio_anchor', 'it_rio_sugar'])
    await user.click(screen.getByTestId('smart-feel-hard'))
    expect(shown()).toEqual(['it_rio_anchor'])
    await user.click(screen.getByTestId('smart-clear'))
    expect(shown()).toHaveLength(3)
  })

  it('the special tags come first among the tag filters, always', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-library'))
    const tags = within(screen.getByRole('group', { name: 'Tags' })).getAllByRole('button').map((b) => b.textContent)
    expect(tags.slice(0, 5)).toEqual(['#frame', '#movement', '#timing', '#musicality', '#style'])
    expect(tags).toContain('#anchor')
  })

  it('untick and tick; OK records the filters and the drills, then plays them', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const { router } = renderApp('/train/smart', client)
    await user.click(await screen.findByTestId('smart-library'))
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

  it('new drills: only ones you haven’t saved, marked New', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-discover'))
    const ids = shown()
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(['it_rio_anchor', 'it_rio_sugar', 'it_wren_walk']).not.toContain(id)
    expect(within(screen.getByTestId(`smart-pick-${ids[0]}`)).getByText('New')).toBeTruthy()
  })

  it('says so when nothing fits', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-library'))
    await user.click(screen.getByTestId('smart-tag-musicality'))
    expect((await screen.findByTestId('smart-none')).textContent).toContain('No drills fit these filters.')
  })

  it('Settings > Smart practice: how many are ticked, and where drills come from', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/settings')
    await user.click(await screen.findByTestId('settings-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/smart'))
    await user.selectOptions(screen.getByTestId('smart-pref-picks'), '1')
    await user.selectOptions(screen.getByTestId('smart-pref-from'), 'library')
    expect(JSON.parse(localStorage.getItem(SMART_PREFS_KEY)!)).toEqual({ picks: 1, from: 'library' })
    await router.navigate('/train/smart')
    // Straight to your library; one ticked.
    await screen.findByTestId('smart-picks')
    expect(screen.queryByText('Which drills?')).toBeNull()
    expect(screen.queryByTestId('smart-change')).toBeNull()
    expect(ticked()).toHaveLength(1)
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
    expect(tagOptions(pool)).toEqual(['frame', 'movement', 'timing', 'musicality', 'style', 'anchor'])
  })

  it('the word match: tags sharing a word, and feel words', () => {
    const tags = ['anchor', 'sugar-push', 'timing', 'whip']
    expect(wordFilters('my anchors and sugar pushes I find hard', tags)).toEqual({ tags: ['anchor', 'sugar-push'], feel: ['hard'] })
    expect(wordFilters('something new for timing', tags)).toEqual({ tags: ['timing'], feel: ['new'] })
    expect(wordFilters('tango', tags)).toEqual({ tags: [], feel: [] })
    expect(cleanFilters({ tags: ['#Anchor', 'nope', 'anchor'], feel: ['easy', 'easy'] }, tags)).toEqual({ tags: ['anchor'], feel: ['easy'] })
  })
})
