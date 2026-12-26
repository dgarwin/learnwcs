// "/" opens on Train for everyone, whatever they're here for; your
// dance move is a few frames on the sprite grid, the same everywhere.
import { DanceMove } from '@8bit/shared'
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { DANCE_MOVES, MOVES, moveFrame } from '../src/pixel/moves.ts'
import { spriteRects } from '../src/pixel/sprite.ts'
import { renderApp } from './render.tsx'

describe('the app opens on Train', () => {
  it('for everyone, here for friends or for dancing; Settings has no choice of page', async () => {
    for (const focus of ['friends', 'train'] as const) {
      const client = createFakeClient()
      await client.saveMe({ focus })
      const view = renderApp('/', client)
      await screen.findByTestId('screen-train')
      expect(view.router.state.location.pathname).toBe('/train')
      view.unmount()
    }
    renderApp('/settings')
    await screen.findByTestId('log-out')
    expect(screen.queryByText('Open the app on')).toBeNull()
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

describe('starter drills', () => {
  it('the removed steps (move, here for, catchphrase, studio): an old link goes on to picking drills', async () => {
    for (const step of ['move', 'learn', 'catchphrase', 'studio']) {
      const { router, unmount } = renderApp(`/start/${step}?from=maya`, createFakeClient({ newUser: true }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/start/drills'))
      expect(router.state.location.search).toBe('?from=maya')
      unmount()
    }
  })

  it('the starter collection follows the level (placeholder content)', async () => {
    const { starterCircuitIds, levelCircuits, STARTER } = await import('@8bit/shared')
    expect(starterCircuitIds('novice')).toEqual(['ci_starter_novice'])
    expect(starterCircuitIds('social')).toEqual([...STARTER.circuits])
    expect(starterCircuitIds()).toEqual([...STARTER.circuits])
    expect(Object.keys(levelCircuits())).toHaveLength(6)
  })
})
