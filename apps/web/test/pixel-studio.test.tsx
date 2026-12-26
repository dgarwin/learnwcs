// Studio: rooms and the shelf of awards. Sprite: role and scale.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Sprite } from '../src/pixel/Sprite.tsx'
import { Studio } from '../src/pixel/Studio.tsx'
import { ROOM_COLORS, ROOMS, shelfFit, studioSvgString } from '../src/pixel/studio.ts'

describe('Studio', () => {
  it('den uses the mockup colours, and every room has a preset', () => {
    expect(ROOM_COLORS.den).toEqual({ wall: '#2b2350', floor: '#6b4a32', accent: '#ff7a66' })
    for (const r of ROOMS) expect(Object.values(ROOM_COLORS[r]).every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
    expect(new Set(ROOMS.map((r) => ROOM_COLORS[r].wall)).size).toBe(4)
  })

  it('draws a shelf of awards, books then drills, and no buttons: the list below opens them', () => {
    const { container } = render(<Studio room="den" shelf={['book', 'drill', 'drill']} />)
    expect(screen.queryAllByRole('button')).toEqual([])
    expect(container.querySelector('g[data-shelf]')?.getAttribute('data-shelf')).toBe('book drill drill')
    // An empty shelf is still there, waiting.
    const empty = render(<Studio room="den" />).container.querySelector('g[data-shelf]')
    expect(empty?.querySelectorAll('rect, path').length).toBeGreaterThan(0)
  })

  it('fits what it can on the shelf, in order', () => {
    expect(shelfFit(['book', 'drill'])).toBe(2)
    expect(shelfFit(Array(40).fill('book'))).toBeLessThan(40)
    expect(shelfFit(Array(40).fill('drill'))).toBeLessThan(shelfFit(Array(40).fill('book')))
  })

  it('draws the owner when given a look', () => {
    const { container } = render(<Studio look={{ hair: '#123456' }} />)
    expect(container.querySelector('[data-owner] path[fill="#123456"]')).toBeTruthy()
  })

  it('svg string has the room colours, and its shelf', () => {
    expect(studioSvgString({ room: 'rooftop', scale: 2 })).toContain('fill="#1b3a5c"')
    // A book's teal cover, and a drill's gold body.
    expect(studioSvgString({ shelf: ['book'] })).toContain('fill="#3fd6c4"')
    expect(studioSvgString({ shelf: ['drill'] })).toContain('fill="#ffc94a"')
  })
})

describe('Sprite', () => {
  it('is an image with a name when labelled, decorative otherwise, at integer scales', () => {
    const { container } = render(
      <>
        <Sprite aria-label="Maya" size={2.6} />
        <Sprite height={100} />
      </>,
    )
    const img = screen.getByRole('img', { name: 'Maya' })
    expect(img.getAttribute('width')).toBe('66')
    expect(img.getAttribute('shape-rendering')).toBe('crispEdges')
    const deco = container.querySelectorAll('svg')[1]
    expect(deco.getAttribute('aria-hidden')).toBe('true')
    expect(deco.getAttribute('height')).toBe('120')
  })
})

describe('the share pose', () => {
  it("is a still of the dancer's own move (twerk: hips popped), the plain dance pose without one", async () => {
    const { SHARE_POSE } = await import('../src/pixel/sharePose.ts')
    const { MOVES } = await import('../src/pixel/moves.ts')
    const { spritePixels } = await import('../src/pixel/sprite.ts')
    const look = { skin: '#e0a878', hair: '#4a2a17', hairLong: false, top: '#ff7a66', bottom: '#26324f', shoes: '#f5f0e6' }
    const twerk = SHARE_POSE(look, 'twerk')
    expect(twerk).toMatchObject({ facing: 'side', rects: MOVES.twerk.frames[1].rects, look })
    expect(twerk).not.toHaveProperty('dy')
    expect(SHARE_POSE(look)).toEqual({ look, pose: 'dance' })
    // Every move draws differently from the plain pose, so a still never hides which move you picked.
    const plain = JSON.stringify(spritePixels(SHARE_POSE(look)))
    for (const m of ['floss', 'twerk', 'ghost-lead', 'ghost-follow', 'carlton'] as const) {
      expect(JSON.stringify(spritePixels(SHARE_POSE(look, m))), m).not.toBe(plain)
    }
  })
})
