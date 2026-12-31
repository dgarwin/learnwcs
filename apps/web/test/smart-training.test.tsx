// Smart training: library or new drills, then say what you want (the word
// match stands in for the model in the fake) or Decide for me (two from the
// library by spaced practice, one new). Picks are kept; skips make a drill
// less likely.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { skipWeight, wordPick, type SmartCandidate } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { decideForMe, discoverDrills, draw, likelihood } from '../src/features/training/smartPick.ts'
import { renderApp } from './render.tsx'

const picksShown = () => within(screen.getByTestId('smart-picks')).getAllByRole('listitem').map((li) => li.dataset.testid!.replace('smart-pick-', ''))

describe('Smart training', () => {
  it('is first on Train and asks which drills, then what to train', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await user.click(await screen.findByTestId('way-smart'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/smart'))
    expect(await screen.findByText('Which drills?')).toBeTruthy()
    await user.click(screen.getByTestId('smart-library'))
    expect(screen.getByText('What do you want to train?')).toBeTruthy()
    // Nothing typed: Decide for me. Typed: Find drills.
    expect(screen.getByTestId('smart-decide').textContent).toBe('Decide for me')
    await user.type(screen.getByTestId('smart-ask'), 'anchor')
    expect(screen.getByTestId('smart-find').textContent).toBe('Find drills')
    await user.click(screen.getByTestId('smart-change'))
    expect(screen.getByText('Which drills?')).toBeTruthy()
  })

  it('Decide for me: two from your library and one new, kept as given; Start plays them', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const { router } = renderApp('/train/smart', client)
    await user.click(await screen.findByTestId('smart-library'))
    await user.click(screen.getByTestId('smart-decide'))
    const ids = await waitFor(() => picksShown())
    expect(ids).toHaveLength(3)
    const mine = ['it_wren_walk', 'it_rio_anchor', 'it_rio_sugar']
    expect(ids.slice(0, 2).every((id) => mine.includes(id))).toBe(true)
    expect(['it_maya_stretch', 'it_maya_bop', 'it_rio_lead']).toContain(ids[2])
    expect(within(screen.getByTestId(`smart-pick-${ids[2]}`)).getByText('New')).toBeTruthy()
    const start = screen.getByTestId('smart-start')
    const href = new URL(start.getAttribute('href')!, 'http://x')
    expect(href.pathname).toBe('/train/play')
    expect(href.searchParams.get('mix')!.split(',')).toHaveLength(3)
    expect(href.searchParams.get('smart')).toMatch(/^pick_/)
    await user.click(start)
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/play'))
  })

  it('what you describe picks by names and tags, from the place you chose', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-library'))
    await user.type(screen.getByTestId('smart-ask'), 'my anchor')
    await user.click(screen.getByTestId('smart-find'))
    await waitFor(() => expect(picksShown()).toEqual(['it_rio_anchor']))
    await user.click(screen.getByTestId('smart-again'))
    await user.click(screen.getByTestId('smart-change'))
    await user.click(screen.getByTestId('smart-discover'))
    await user.clear(screen.getByTestId('smart-ask'))
    await user.type(screen.getByTestId('smart-ask'), 'anchors')
    await user.click(screen.getByTestId('smart-find'))
    // New drills only: not the anchor drill you already saved.
    await waitFor(() => expect(picksShown().sort()).toEqual(['it_maya_bop', 'it_maya_stretch']))
  })

  it('says so when nothing fits', async () => {
    const user = userEvent.setup()
    renderApp('/train/smart')
    await user.click(await screen.findByTestId('smart-library'))
    await user.type(screen.getByTestId('smart-ask'), 'tango')
    await user.click(screen.getByTestId('smart-find'))
    expect((await screen.findByTestId('smart-none')).textContent).toContain('Nothing in your library fits that.')
  })

  it('a skip in a Smart session is kept, against that pick', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const { pickId } = await client.smartPick({ mode: 'decide', source: 'library', given: [{ id: 'it_rio_anchor', title: 'Anchor triple, 8 counts', from: 'library' }, { id: 'it_rio_sugar', title: 'Sugar push stretch', from: 'library' }] })
    renderApp(`/train/play?mix=${encodeURIComponent('i.it_rio_anchor.60,i.it_rio_sugar.60')}&smart=${pickId}`, client)
    await user.click(await screen.findByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    await waitFor(async () => expect(await client.smartSkips()).toEqual({ it_rio_anchor: 1 }))
  })

  it('a skip outside Smart training is not', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp(`/train/play?mix=${encodeURIComponent('i.it_rio_anchor.60,i.it_rio_sugar.60')}`, client)
    await user.click(await screen.findByTestId('player-skip'))
    await user.click(await screen.findByTestId('confirm-ok'))
    expect(await screen.findByText('2 of 2', { exact: true })).toBeTruthy()
    expect(await client.smartSkips()).toEqual({})
  })
})

describe('Smart training picking', () => {
  const entry = (id: string, tags: string[] = []) => ({ kind: 'item', id, tags, savedAt: '2026-01-01T00:00:00.000Z', item: { id, title: id, tags } }) as never

  it('each skip halves how likely a drill is', () => {
    expect([0, 1, 2].map(skipWeight)).toEqual([1, 0.5, 0.25])
    expect(likelihood(0, 0)).toBeGreaterThan(likelihood(1, 0))
    expect(likelihood(0, 2)).toBeLessThan(likelihood(1, 0))
  })

  it('draws by weight, without repeats', () => {
    let r = 0
    const seq = [0.99, 0]
    expect(draw(['a', 'b', 'c'], () => 1, 2, () => seq[r++])).toEqual(['c', 'a'])
    expect(draw(['a', 'b'], (x) => (x === 'a' ? 0 : 1), 1, () => 0)).toEqual(['b'])
  })

  it('decide: a drill you keep skipping comes up less', () => {
    const lib = [entry('a'), entry('b'), entry('c')]
    const fresh = discoverDrills([{ id: 'n', title: 'n', tags: [] } as never], new Set())
    let mostly = 0
    for (let i = 0; i < 200; i++) {
      const got = decideForMe(lib, {}, fresh, { a: 6 }).map((d) => d.id)
      expect(got).toHaveLength(3)
      expect(got[2]).toBe('n')
      if (!got.includes('a')) mostly++
    }
    expect(mostly).toBeGreaterThan(150)
  })

  it('decide: short on Discover, the library fills in; short on the library, Discover does', () => {
    expect(decideForMe([entry('a'), entry('b'), entry('c')], {}, [], {}).map((d) => d.id).sort()).toEqual(['a', 'b', 'c'])
    const fresh = discoverDrills(['x', 'y', 'z'].map((id) => ({ id, title: id, tags: [] }) as never), new Set())
    expect(decideForMe([entry('a')], {}, fresh, {}).map((d) => d.id)).toHaveLength(3)
    expect(decideForMe([], {}, [], {})).toEqual([])
  })

  it('the word match counts tags over names, and skips against', () => {
    const c = (id: string, title: string, tags: string[], skips = 0): SmartCandidate => ({ id, title, tags, from: 'library', skips })
    const pool = [c('t', 'Triple steps', ['anchor']), c('n', 'Anchor drill', []), c('x', 'Whips', ['whip'])]
    expect(wordPick('anchoring', pool)).toEqual(['t', 'n'])
    expect(wordPick('anchor', [c('t', 'Triple steps', ['anchor'], 3), c('n', 'Anchor drill', [])])).toEqual(['n', 't'])
    expect(wordPick('tango', pool)).toEqual([])
  })
})
