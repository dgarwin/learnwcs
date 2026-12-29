import { describe, expect, it } from 'vitest'
import { STARTER_OWNER, TOP_DRILLS, type ItemDoc } from '@8bit/shared'
import { topDrills, type Saved } from '../src/discover/job.ts'

type It = Pick<ItemDoc, 'owner' | 'visibility' | 'type' | 'discover'>
const drill = (owner: string, visibility: ItemDoc['visibility'] = 'public', discover = true): It => ({ owner: { kind: 'user', id: owner }, visibility, type: 'drill', discover })
const save = (uid: string, id: string, kind = 'item'): Saved => ({ uid, kind, id })

describe('Top drills', () => {
  it('counts the people who saved each public drill, not its owner, most first', () => {
    const items = new Map<string, It>([['a', drill('u_ann')], ['b', drill('u_bo')], ['c', drill('u_cy')]])
    const saved = [save('u_ann', 'a'), save('u_x', 'a'), save('u_y', 'a'), save('u_x', 'b'), save('u_y', 'b'), save('u_z', 'b'), save('u_cy', 'c')]
    // a: 2 (its owner's own copy doesn't count); b: 3; c: only its owner.
    expect(topDrills(saved, items)).toEqual([{ id: 'b', copies: 3 }, { id: 'a', copies: 2 }])
  })

  it('leaves out private drills, public ones not in Discover, collections, the starter drills and drills that are gone', () => {
    const items = new Map<string, It>([['p', drill('u_ann', 'private')], ['n', drill('u_ann', 'public', false)], ['s', drill(STARTER_OWNER)], ['ok', drill('u_ann')]])
    const saved = [save('u_x', 'p'), save('u_x', 'n'), save('u_x', 's'), save('u_x', 'gone'), save('u_x', 'ci_1', 'circuit'), save('u_x', 'ok')]
    expect(topDrills(saved, items)).toEqual([{ id: 'ok', copies: 1 }])
  })

  it(`keeps the top ${TOP_DRILLS}, ties by id`, () => {
    const items = new Map<string, It>()
    const saved: Saved[] = []
    for (let i = 0; i < 30; i++) {
      const id = `d${String(i).padStart(2, '0')}`
      items.set(id, drill('u_ann'))
      saved.push(save('u_x', id))
    }
    const top = topDrills(saved, items)
    expect(top).toHaveLength(TOP_DRILLS)
    expect(top[0]).toEqual({ id: 'd00', copies: 1 })
  })
})
