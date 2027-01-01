// spritePixels: the sprite art as data. Deterministic, palette-only, inside the grid.
import { describe, expect, it } from 'vitest'
import {
  ARMS,
  DEFAULT_LOOK,
  FACINGS,
  LEGS,
  OUTLINE,
  POSES,
  scaleForHeight,
  SHADOW,
  SPRITE_H,
  SPRITE_W,
  spritePalette,
  spritePixels,
  spriteSvgString,
  walkFrames,
  type SpriteArt,
} from '../src/pixel/sprite.ts'

const MAYA = { hair: '#1d130e', skin: '#9a6440', top: '#3fd6c4', bottom: '#26324f', shoes: '#f5f0e6', hairLong: true }

const combos: SpriteArt[] = []
for (const facing of FACINGS)
  for (const pose of POSES)
    for (const arms of ARMS)
      for (const legs of LEGS)
        for (const flip of [false, true])
          for (const look of [undefined, MAYA]) combos.push({ facing, pose, arms, legs, flip, look })

describe('spritePixels', () => {
  it('is deterministic', () => {
    for (const c of combos) expect(spritePixels(c)).toEqual(spritePixels(structuredClone(c)))
    expect(spriteSvgString({ facing: 'side', legs: 'step' })).toBe(spriteSvgString({ facing: 'side', legs: 'step' }))
  })

  it('paints only palette colours', () => {
    for (const c of combos) {
      const palette = new Set(spritePalette(c.look))
      for (const p of spritePixels(c)) expect(palette.has(p.color), `${p.color} in ${JSON.stringify(c)}`).toBe(true)
    }
  })

  it('keeps the body inside 20×28 and the outline within one pixel of it', () => {
    for (const c of combos) {
      for (const p of spritePixels(c)) {
        expect(Number.isInteger(p.x) && Number.isInteger(p.y) && p.w > 0 && p.h > 0).toBe(true)
        const pad = p.layer === 'outline' ? 1 : 0
        expect(p.x).toBeGreaterThanOrEqual(-pad)
        expect(p.y).toBeGreaterThanOrEqual(-pad)
        expect(p.x + p.w).toBeLessThanOrEqual(SPRITE_W + pad)
        expect(p.y + p.h).toBeLessThanOrEqual(SPRITE_H + pad)
      }
    }
  })

  it('draws in the mockup order: shadow, outline, top, bottom, skin, hair, shoes, eyes', () => {
    const px = spritePixels({ look: DEFAULT_LOOK })
    expect(px[0]).toMatchObject({ layer: 'shadow', color: SHADOW, opacity: 0.35, x: 4, y: 27, w: 12, h: 1 })
    const colours = px.filter((p) => p.layer === 'body').map((p) => p.color)
    const order = [DEFAULT_LOOK.top, DEFAULT_LOOK.bottom, DEFAULT_LOOK.skin, DEFAULT_LOOK.hair, DEFAULT_LOOK.shoes]
    expect([...new Set(colours)]).toEqual(order)
    expect(px.filter((p) => p.layer === 'eyes')).toEqual([
      { x: 8, y: 3, w: 1, h: 2, color: OUTLINE, layer: 'eyes' },
      { x: 11, y: 3, w: 1, h: 2, color: OUTLINE, layer: 'eyes' },
    ])
  })

  it('matches the mockup rectangles for front stand (spot check)', () => {
    const body = spritePixels({}).filter((p) => p.layer === 'body').map(({ x, y, w, h }) => [x, y, w, h])
    expect(body).toContainEqual([7, 8, 6, 7]) // top
    expect(body).toContainEqual([7, 1, 6, 6]) // face
    expect(body).toContainEqual([6, 25, 3, 2]) // left shoe
    expect(spritePixels({ facing: 'back' }).filter((p) => p.layer === 'eyes')).toEqual([])
  })

  it('maps hairLong to the mockup’s long hair', () => {
    const short = spritePixels({ look: { ...MAYA, hairLong: false } }).filter((p) => p.color === MAYA.hair)
    const long = spritePixels({ look: MAYA }).filter((p) => p.color === MAYA.hair)
    expect(long.length - short.length).toBe(2)
  })

  it('mirrors when flipped', () => {
    const a = spritePixels({ facing: 'side', arms: 'forward' })
    const b = spritePixels({ facing: 'side', arms: 'forward', flip: true })
    expect(b).toEqual(a.map((p) => ({ ...p, x: SPRITE_W - p.x - p.w })))
  })

  it('snaps target heights to the 28-pixel grid', () => {
    expect([10, 28, 41, 44, 96, 104, 112].map(scaleForHeight)).toEqual([1, 1, 1, 2, 3, 4, 4])
    expect(spriteSvgString({ scale: 3 })).toContain('width="66" height="90" viewBox="-1 -1 22 30"')
  })

  it('walk frames are side-facing leg poses', () => {
    const f = walkFrames(MAYA)
    expect(f.length).toBeGreaterThanOrEqual(2)
    expect(f.length).toBeLessThanOrEqual(4)
    expect(new Set(f.map((x) => x.legs))).toEqual(new Set(['step', 'together']))
    for (const x of f) expect(x.facing).toBe('side')
  })
})

describe('chains', () => {
  const chains = (art: SpriteArt) => spritePixels(art).filter((p) => p.layer === 'chain')
  it('draws two U-shaped necklaces with a gap between them, in gold or silver; any more are not drawn', async () => {
    const { CHAIN_COLORS } = await import('../src/pixel/sprite.ts')
    expect(chains({ look: MAYA })).toEqual([])
    const px = chains({ look: { ...MAYA, chains: ['gold', 'silver', 'gold', 'gold', 'silver'] } })
    const gold = px.filter((p) => p.color === CHAIN_COLORS.gold)
    const silver = px.filter((p) => p.color === CHAIN_COLORS.silver)
    // The short U at the collar, the long U below it.
    expect(gold.map((p) => [p.x, p.y])).toEqual([[8, 8], [9, 9], [10, 9], [11, 8]])
    expect(silver.map((p) => [p.x, p.y])).toEqual([[7, 9], [7, 10], [8, 11], [9, 12], [10, 12], [11, 11], [12, 10], [12, 9]])
    // U-shaped: the middle hangs lowest; a clear row between the two at the middle.
    expect(Math.max(...silver.map((p) => p.y)) - Math.max(...gold.map((p) => p.y))).toBeGreaterThanOrEqual(2)
    // Inside the chest.
    for (const p of px) expect(p.x >= 7 && p.x + p.w <= 13).toBe(true)
    expect(new Set(spritePalette({ ...MAYA, chains: ['gold'] }))).toContain(CHAIN_COLORS.gold)
  })
  it('shows on every move frame, facing any way', async () => {
    const { MOVES } = await import('../src/pixel/moves.ts')
    const look = { ...MAYA, chains: ['silver' as const] }
    for (const [m, def] of Object.entries(MOVES)) {
      for (const f of def.frames) {
        const px = chains({ ...f, look })
        expect(px.length, m).toBeGreaterThanOrEqual(4)
        // A U: its middle hangs below its ends.
        expect(Math.max(...px.map((p) => p.y)), m).toBeGreaterThan(Math.min(...px.map((p) => p.y)))
      }
    }
  })
})

describe('crop top', () => {
  it('shows two rows of skin at the waist, in every pose and move', async () => {
    const { spritePixels } = await import('../src/pixel/sprite.ts')
    const { MOVES } = await import('../src/pixel/moves.ts')
    const look = { skin: '#111111', top: '#222222' }
    const skinAt = (px: ReturnType<typeof spritePixels>, y: number) => px.some((p) => p.layer === 'body' && p.color === '#111111' && p.y <= y && p.y + p.h > y && p.w >= 4)
    // A tee: the waist (row 14 of the shirt) is shirt.
    expect(skinAt(spritePixels({ look }), 14)).toBe(false)
    expect(skinAt(spritePixels({ look: { ...look, crop: true } }), 14)).toBe(true)
    expect(skinAt(spritePixels({ look: { ...look, crop: true }, pose: 'dance' }), 14)).toBe(true)
    for (const m of Object.values(MOVES)) {
      for (const f of m.frames) {
        const tee = spritePixels({ ...f, look }).filter((p) => p.color === '#111111').length
        const crop = spritePixels({ ...f, look: { ...look, crop: true } }).filter((p) => p.color === '#111111').length
        expect(crop).toBeGreaterThan(tee)
      }
    }
  })
})

describe('bald', () => {
  it('draws no hair, in every facing, pose and move, long or short; the head stays skin with its outline', async () => {
    const { MOVES } = await import('../src/pixel/moves.ts')
    const look = { skin: '#111111', hair: '#333333', hairLong: true, bald: true }
    const arts: SpriteArt[] = [...FACINGS.flatMap((facing) => POSES.map((pose) => ({ facing, pose }))), ...Object.values(MOVES).flatMap((m) => m.frames)]
    for (const art of arts) {
      const px = spritePixels({ ...art, look })
      expect(px.some((p) => p.color === '#333333')).toBe(false)
      // A head: a skin block at least 4 wide near the top (lower when bent over, as in the twerk).
      expect(px.some((p) => p.layer === 'body' && p.color === '#111111' && p.y <= 4 && p.w >= 4)).toBe(true)
      expect(px.every((p) => p.x >= -1 && p.x + p.w <= SPRITE_W + 1 && p.y >= -1)).toBe(true)
    }
    // With hair, the same look draws it.
    expect(spritePixels({ look: { ...look, bald: false } }).some((p) => p.color === '#333333')).toBe(true)
  })
})
