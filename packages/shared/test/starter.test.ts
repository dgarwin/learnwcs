// The starter content every new player gets: built from the curriculum,
// valid against the schemas, and in the SEED the fake client uses.
import { describe, expect, it } from 'vitest'
import { WEEKS } from '../../../scripts/seed/curriculum.ts'
import { CircuitDoc, ItemDoc, SEED, STARTER, starterCircuits, starterItems } from '../src/index.ts'
import { PARTS } from '../src/starter.ts'

describe('starter content', () => {
  it('copies each curriculum part exactly', () => {
    expect(PARTS).toEqual(WEEKS.map((w) => ({ n: w.n, title: w.title, soloMove: w.soloMove, soloDance: w.soloDance })))
  })
  it('is two public coach drills per part, a circuit per part and one for the whole curriculum', () => {
    const items = starterItems()
    const circuits = starterCircuits()
    expect(STARTER.items).toHaveLength(2 * PARTS.length)
    expect(STARTER.circuits).toEqual([...PARTS.map((p) => `ci_starter_p${p.n}`), 'ci_starter_all'])
    for (const it of Object.values(items)) {
      ItemDoc.parse(it)
      expect(it).toMatchObject({ type: 'drill', visibility: 'public', owner: { kind: 'user' } })
      expect(['u_rio', 'u_wren']).toContain(it.owner.id)
    }
    for (const c of Object.values(circuits)) {
      CircuitDoc.parse(c)
      expect(c.published).toBe(true)
      for (const s of c.steps) expect(items[s.itemId]).toBeDefined()
    }
  })
  it('is in the SEED, owned by the seed coaches', () => {
    for (const id of STARTER.items) expect(SEED.items[id]).toEqual(starterItems()[id])
    for (const id of STARTER.circuits) expect(SEED.circuits[id]).toEqual(starterCircuits()[id])
    expect(SEED.users.u_rio.coach && SEED.users.u_wren.coach).toBe(true)
  })
})
