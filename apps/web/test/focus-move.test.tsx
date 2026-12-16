// What you're here for decides where "/" opens, and Settings changes it; your
// dance move is a few frames on the sprite grid, the same everywhere.
import { DanceMove } from '@8bit/shared'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { DANCE_MOVES, MOVES, moveFrame } from '../src/pixel/moves.ts'
import { spriteRects } from '../src/pixel/sprite.ts'
import { renderApp } from './render.tsx'

describe('open the app on', () => {
  it('opens on the map by default, and on Train once Settings says so', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    const first = renderApp('/', client)
    await screen.findByTestId('screen-map')
    expect(first.router.state.location.pathname).toBe('/map')
    first.unmount()

    const settings = renderApp('/settings', client)
    await user.click(await screen.findByTestId('opens-on-train'))
    await waitFor(() => expect(screen.getByTestId('opens-on-train').getAttribute('aria-pressed')).toBe('true'))
    await waitFor(async () => expect((await client.me())?.focus).toBe('train'))
    settings.unmount()

    const again = renderApp('/', client)
    await screen.findByTestId('screen-train')
    expect(again.router.state.location.pathname).toBe('/train')
  })
})

describe('dance moves', () => {
  it('has every move, each with frames inside the 20×28 grid', () => {
    expect([...DANCE_MOVES].sort()).toEqual([...DanceMove.options].sort())
    for (const m of DANCE_MOVES) {
      expect(MOVES[m].frames.length).toBeGreaterThan(1)
      for (let i = 0; i < MOVES[m].frames.length; i++) {
        const { dy: _dy, ...art } = moveFrame(m, i)
        for (const [x, y, w, h] of spriteRects(art)) {
          expect(x).toBeGreaterThanOrEqual(0)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(x + w).toBeLessThanOrEqual(20)
          expect(y + h).toBeLessThanOrEqual(28)
        }
      }
    }
  })

  it('loops its frames, and with no move is the plain dance pose', () => {
    const n = MOVES.floss.frames.length
    expect(moveFrame('floss', n)).toEqual(moveFrame('floss', 0))
    expect(moveFrame(undefined, 3)).toEqual({ pose: 'dance' })
  })
})

describe('social or competitor', () => {
  it('a competitor picks a WSDC level, and starts with that level’s circuit', async () => {
    const { createFakeClient: make } = await import('../src/data/fake.ts')
    const client = make({ newUser: true })
    const user = userEvent.setup()
    const { router } = renderApp('/start/learn', client)
    await user.click(await screen.findByTestId('learn-no'))
    await screen.findByRole('heading', { level: 1, name: 'How do you dance?' })
    await user.click(screen.getByTestId('kind-competitor'))
    await screen.findByRole('heading', { level: 1, name: 'Your WSDC level' })
    expect(screen.getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('level-'))).toHaveLength(6)
    await user.click(screen.getByTestId('level-novice'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/start/catchphrase'))
    const { readDraft } = await import('../src/features/onboarding/draft.ts')
    expect(readDraft()).toMatchObject({ focus: 'train', learn: false, level: 'novice' })
  })

  it('the starter circuit follows the level (placeholder content)', async () => {
    const { starterCircuitIds, levelCircuits, STARTER } = await import('@8bit/shared')
    expect(starterCircuitIds('novice')).toEqual(['ci_starter_novice'])
    expect(starterCircuitIds('social')).toEqual([...STARTER.circuits])
    expect(starterCircuitIds()).toEqual([...STARTER.circuits])
    expect(Object.keys(levelCircuits())).toHaveLength(6)
  })
})
