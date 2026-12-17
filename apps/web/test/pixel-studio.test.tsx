// Studio: rooms, hotspots as real buttons, keyboard access. Sprite: role and scale.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Sprite } from '../src/pixel/Sprite.tsx'
import { Studio } from '../src/pixel/Studio.tsx'
import { ROOM_COLORS, ROOMS, slotFor, studioSvgString } from '../src/pixel/studio.ts'

const ITEMS = {
  video: { title: 'Sugar push basics' },
  song: { title: 'Stay' },
  note: { title: 'Anchor' },
  drill: { title: 'Ladder' },
}

describe('Studio', () => {
  it('den uses the mockup colours, and every room has a preset', () => {
    expect(ROOM_COLORS.den).toEqual({ wall: '#2b2350', floor: '#6b4a32', accent: '#ff7a66' })
    for (const r of ROOMS) expect(Object.values(ROOM_COLORS[r]).every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
    expect(new Set(ROOMS.map((r) => ROOM_COLORS[r].wall)).size).toBe(4)
  })

  it('renders a button per filled slot only, named by type and title', () => {
    render(<Studio room="den" items={{ video: ITEMS.video, note: ITEMS.note, song: null }} onItemTap={() => {}} />)
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(['Video: Sugar push basics', 'Note: Anchor'])
  })

  it('draws the items but no buttons when nothing opens them (a share preview)', () => {
    const { container } = render(<Studio room="den" items={{ video: ITEMS.video, note: ITEMS.note }} />)
    expect(screen.queryAllByRole('button')).toEqual([])
    expect(container.querySelectorAll('g[data-slot]')).toHaveLength(2)
  })

  it('Tab reaches each hotspot and Enter calls onItemTap', async () => {
    const user = userEvent.setup()
    const onItemTap = vi.fn()
    render(<Studio room="loft" items={ITEMS} onItemTap={onItemTap} />)
    for (const [slot, name] of [['video', 'Video: Sugar push basics'], ['song', 'Song: Stay'], ['note', 'Note: Anchor'], ['drill', 'Drill: Ladder']]) {
      await user.tab()
      expect(document.activeElement).toBe(screen.getByRole('button', { name }))
      await user.keyboard('{Enter}')
      expect(onItemTap).toHaveBeenLastCalledWith(slot)
    }
    expect(onItemTap).toHaveBeenCalledTimes(4)
  })

  it('draws the owner when given a look', () => {
    const { container } = render(<Studio look={{ hair: '#123456' }} />)
    expect(container.querySelector('[data-owner] path[fill="#123456"]')).toBeTruthy()
  })

  it('playlists sit in the song slot; svg string has the room colours', () => {
    expect(slotFor('playlist')).toBe('song')
    expect(studioSvgString({ room: 'rooftop', scale: 2 })).toContain('fill="#1b3a5c"')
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
