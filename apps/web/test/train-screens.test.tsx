// WS-TRAIN screens over the fake client: Train (S15), the drill player,
// rating and session done (S16–S18), logging practice, the library (S19) and
// the circuit builder (S21).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('Train picker (S15)', () => {
  it('is three steps: library, circuit, practice; each with one button, none about the studio', async () => {
    renderApp('/train')
    expect(await screen.findByRole('heading', { level: 1, name: 'Train' })).toBeTruthy()
    const steps = within(screen.getByRole('list', { name: 'Train in three steps' })).getAllByRole('listitem')
    expect(steps.map((li) => li.querySelector('b')!.textContent)).toEqual(['Drills & videos', 'Build a circuit', 'Practice'])
    expect(screen.getByTestId('add-to-library').getAttribute('href')).toBe('/library/add?for=train')
    expect(screen.getByTestId('way-carte').getAttribute('href')).toBe('/library?for=train')
    expect(screen.getByTestId('new-circuit').getAttribute('href')).toBe('/circuits/new')
    const ways = within(screen.getByRole('navigation', { name: 'Ways to practice' })).getAllByRole('link')
    expect(ways.map((a) => [a.querySelector('b')!.textContent, a.getAttribute('href')])).toEqual([
      ['Smart', '/train/smart'],
      ['Circuit', '/train/circuits'],
      ['Log it', '/train/play?mode=log'],
    ])
    // The fake has drills in the library and a circuit: steps 1 and 2 show done.
    await waitFor(() => expect(screen.getByTestId('step-library').dataset.done).toBe('1'))
    await waitFor(() => expect(screen.getByTestId('step-circuit').dataset.done).toBe('1'))
    expect(screen.getByLabelText('Step 1, done')).toBeTruthy()
    expect(screen.getByTestId('train-board').getAttribute('href')).toBe('/ranks')
    expect(screen.getByTestId('train-steps').textContent).not.toMatch(/studio/i)
    // Nothing guilt-tripping on the picker.
    expect(document.body.textContent).not.toMatch(/streak|missed|you haven/i)
  })

  it('smart circuit: a budget and the drills it picked; tapping them starts', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train/smart')
    expect(await screen.findByRole('heading', { level: 1, name: 'Smart circuit' })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('due-drills').textContent).toBe('Anchor triple, 8 counts'))
    expect(screen.getByTestId('start-smart').getAttribute('href')).toBe('/train/play?mode=smart&min=1')
    await user.click(screen.getByRole('button', { name: '5 min' }))
    await waitFor(() => expect(screen.getByTestId('due-drills').textContent).toContain('Sugar push stretch'))
    expect(screen.getByTestId('start-smart').getAttribute('href')).toBe('/train/play?mode=smart&min=5')
    expect(screen.queryByRole('link', { name: 'Start' })).toBeNull()
    expect(router.state.location.search).toBe('?min=5')
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/train')
  })

  it('circuit: yours and saved ones, each opens the player', async () => {
    renderApp('/train/circuits')
    const circuits = await screen.findByTestId('train-circuits')
    expect((await within(circuits).findByRole('link', { name: /Ten-minute warm-up/ })).getAttribute('href')).toBe('/train/play?circuit=ci_rio_warmup')
  })
})

describe('drill player, rating and session done (S16–S18)', () => {
  it('plays a smart drill, rates it with SM-2, and saves a session of days and minutes', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/train/play?mode=smart&min=1')
    expect(await screen.findByTestId('drill-timer')).toBeTruthy()
    expect(screen.getByTestId('current-drill').textContent).toContain('Anchor triple, 8 counts')
    expect(screen.getByTestId('beat-badge').textContent).toBe('BOOMTICK')
    expect(screen.getByTestId('practice-track')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Resume' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Resume' }))
    await user.click(screen.getByRole('button', { name: 'Done with this one' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'How did “Anchor triple, 8 counts” feel?' })).toBeTruthy()
    const choices = screen.getByTestId('rate-choices')
    expect(within(choices).getByRole('button', { name: /Hard/ }).textContent).toContain('Back tomorrow')
    await user.click(within(choices).getByRole('button', { name: /Easy/ }))

    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('done-days').textContent).toMatch(/^\d+ days?$/))
    expect(screen.getByTestId('done-minutes').textContent).toMatch(/^\d+ min$/)
    expect(document.body.textContent).not.toMatch(/streak|learned|moves? learned|missed/i)

    await waitFor(() => expect(client.db.drills['u_me/it_rio_anchor'].lastRating).toBe('easy'))
    const mine = Object.entries(client.db.sessions).filter(([k, s]) => k.startsWith('u_me/') && s.items.includes('it_rio_anchor'))
    expect(mine).toHaveLength(1)
    expect(mine[0][1].kind).toBe('smart')
  })

  it('session done plays your own move (twerk), not a stock pose', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.users.u_me.move = 'twerk'
    renderApp('/train/play?mode=log&min=5', client)
    await user.click(await screen.findByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 5 minutes' }))
    const studio = await screen.findByTestId('done-studio')
    await waitFor(() => expect(studio.querySelector('[data-owner]')?.getAttribute('data-move')).toBe('twerk'))
  })
  it('logging practice is the same flow: set the minutes, land on session done', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/train/play?mode=log&min=5')
    expect(await screen.findByTestId('log-minutes')).toBeTruthy()
    expect(screen.getByTestId('log-minutes').textContent).toBe('5 min')
    await user.click(screen.getByRole('button', { name: 'One minute more' }))
    await user.click(screen.getByRole('button', { name: 'Library' }))
    const library = await screen.findByRole('radiogroup', { name: 'Your library' })
    await user.click(within(library).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Log 6 minutes' }))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
    expect(screen.getByTestId('screen-session-done').textContent).toContain('NICE WORK · 6 MINUTES')
    expect(screen.getByRole('button', { name: 'Share my practice' })).toBeTruthy()
    await waitFor(() => expect(Object.values(client.db.sessions).some((s) => s.kind === 'log' && s.seconds === 360 && s.items.length === 1 && !!s.note)).toBe(true))
  })

  it('a circuit plays every step in order, without rating', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?circuit=ci_rio_warmup')
    expect(await screen.findByText('1 of 3')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Walk-walk on the line'))
    await user.click(screen.getByRole('button', { name: 'Done with this one' }))
    await waitFor(() => expect(screen.getByTestId('current-drill').textContent).toContain('Anchor triple'))
    await user.click(screen.getByRole('button', { name: 'Done with this one' }))
    await user.click(await screen.findByRole('button', { name: 'Done with this one' }))
    expect(await screen.findByTestId('screen-session-done')).toBeTruthy()
  })
})

describe('library (S19)', () => {
  it('filters by type and tag and searches', async () => {
    const user = userEvent.setup()
    renderApp('/library')
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(5))
    await user.click(screen.getByRole('button', { name: 'Drills' }))
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3))
    await user.click(screen.getByRole('button', { name: /^All/ }))
    await user.click(screen.getByRole('button', { name: '#footwork' }))
    expect(within(list).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(
      expect.arrayContaining(['Walk-walk on the line', 'Anchor triple, 8 counts']),
    )
    await user.click(screen.getByRole('button', { name: '#footwork' }))
    await user.type(screen.getByLabelText('Search your library'), 'stretch')
    await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThanOrEqual(1))
    for (const li of within(list).getAllByRole('listitem')) expect(li.textContent?.toLowerCase()).toContain('stretch')
  })

  it('tags an entry', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/library')
    await user.click(await screen.findByRole('button', { name: 'Tags for Stretch and anchor demo' }))
    const input = screen.getByLabelText('Your tags for Stretch and anchor demo')
    await user.type(input, '#Styling, musicality')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await client.library()).find((l) => l.id === 'it_maya_video')?.tags).toEqual(['styling', 'musicality']))
  })
})

describe('circuit builder (S21)', () => {
  it('builds, reorders and times a 4-step circuit; the total is the sum; smart drills save it; no studio switch', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/circuits/new')
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Morning triples')
    for (const title of ['Stretch and anchor demo', 'Anchor triple, 8 counts', 'Walk-walk on the line', 'Sugar push stretch']) {
      await user.click(screen.getByRole('button', { name: '+ Add from my library' }))
      const pick = await screen.findByTestId('circuit-candidates')
      await user.click(within(pick).getByRole('button', { name: new RegExp(title) }))
    }
    expect(screen.getByTestId('circuit-total').textContent).toBe('7:02 total') // 212 + 60 + 60 + 90
    await user.click(screen.getByRole('button', { name: '15 seconds more for Anchor triple, 8 counts' }))
    await user.click(screen.getByRole('button', { name: '15 seconds less for Sugar push stretch' }))
    await user.click(screen.getByRole('button', { name: 'Move Sugar push stretch up' }))
    expect(screen.getByTestId('step-3').textContent).toContain('Sugar push stretch')
    expect(screen.getByTestId('circuit-total').textContent).toBe('7:02 total')
    await user.click(screen.getByRole('switch', { name: 'Add to smart drills' }))
    expect(screen.queryByRole('switch', { name: /studio/i })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save circuit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/circuits'))

    const [id, c] = Object.entries(client.db.circuits).find(([, x]) => x.name === 'Morning triples')!
    expect(c.published).toBe(true)
    expect(c.steps.map((s) => s.itemId)).toEqual(['it_maya_video', 'it_rio_anchor', 'it_rio_sugar', 'it_wren_walk'])
    expect(c.steps.map((s) => s.seconds)).toEqual([212, 75, 75, 60])
    expect(c.totalSec).toBe(c.steps.reduce((s, x) => s + x.seconds, 0))
    expect(client.db.library[`u_me/${id}`]).toBeTruthy()
  })

  it('greys out Save until it has a name and a step', async () => {
    const user = userEvent.setup()
    renderApp('/circuits/new')
    const save = await screen.findByRole('button', { name: 'Save circuit' })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'X')
    expect((save as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: '+ Add from my library' }))
    await user.click(within(await screen.findByTestId('circuit-candidates')).getByRole('button', { name: /Sugar push stretch/ }))
    expect((screen.getByRole('button', { name: 'Save circuit' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('My practice cheer', () => {
  it('celebrates any practice, and none is an invitation, never a failing', async () => {
    const { practiceCheer } = await import('../src/features/training/practiceCheer.ts')
    expect(practiceCheer(0, 'December')).toBe('December is wide open. Any practice, any length, counts.')
    expect(practiceCheer(1, 'December')).toMatch(/That counts/)
    expect(practiceCheer(2, 'December')).toMatch(/2 days .* Nice!/)
    expect(practiceCheer(20, 'December')).toMatch(/machine/)
    for (const n of [0, 1, 5, 30]) expect(practiceCheer(n, 'May')).not.toMatch(/streak|missed|only|behind/i)
  })

  it('Train shows a star per day of the month, gold for days danced', async () => {
    renderApp('/train')
    const stars = await screen.findByTestId('train-stars')
    expect(stars.children.length).toBeGreaterThanOrEqual(28)
    expect(stars.getAttribute('aria-label')).toMatch(/^\d+ of \d+ days in \w+ danced$/)
    expect(screen.getByTestId('train-cheer').textContent).toBeTruthy()
  })
})
