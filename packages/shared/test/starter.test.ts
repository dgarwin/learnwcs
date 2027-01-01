// The starter content every new player gets: built from the curriculum,
// valid against the schemas, and in the SEED the fake client uses.
import { describe, expect, it } from 'vitest'
import { WEEKS } from '../../../scripts/seed/curriculum.ts'
import { CircuitDoc, ItemDoc, SEED, STARTER, starterCircuits, starterItems } from '../src/index.ts'
import { PARTS, STARTER_WEEKS } from '../src/starter.ts'

describe('starter content', () => {
  it('copies each curriculum part exactly', () => {
    const weeks = STARTER_WEEKS.map((n) => WEEKS.find((w) => w.n === n)!)
    expect(PARTS).toEqual(weeks.map((w) => ({
      n: w.n, title: w.title, yours: w.yours, feel: w.feel, soloMove: w.soloMove, soloDance: w.soloDance, leaderGame: w.leaderGame, followerGame: w.followerGame,
    })))
  })
  it('is four circuits of four public one-minute drills from the house coach', () => {
    const items = starterItems()
    const circuits = starterCircuits()
    // The tutorial drill, the ten starter drills, the 16 older curriculum drills, and their lead and follow partner drills.
    expect(STARTER.items).toHaveLength(35)
    expect(STARTER.items[0]).toBe('it_tutorial')
    expect(STARTER.circuits).toEqual(['ci_starter_p1', 'ci_starter_p3', 'ci_starter_p4', 'ci_starter_p5'])
    expect(Object.values(circuits).map((c) => c.name)).toEqual([
      'Learn WCS 1: Dance Fundamentals', 'Learn WCS 2: Our First Patterns', 'Learn WCS 3: West Coast Swing Footwork', 'Learn WCS 4: Using Your Arms',
    ])
    for (const it of Object.values(items)) {
      ItemDoc.parse(it)
      expect(it).toMatchObject({ type: 'drill', visibility: 'public', owner: { kind: 'user' } })
      expect(it.owner.id).toBe('u_wren')
    }
    for (const c of Object.values(circuits)) {
      CircuitDoc.parse(c)
      expect(c.published).toBe(true)
      expect(c.steps).toHaveLength(4)
      for (const s of c.steps) expect(items[s.itemId]).toBeDefined()
    }
  })
  it('is in the SEED, owned by the seed coaches', () => {
    for (const id of STARTER.items) expect(SEED.items[id]).toEqual(starterItems()[id])
    for (const id of STARTER.circuits) expect(SEED.circuits[id]).toEqual(starterCircuits()[id])
    expect(SEED.users.u_rio.coach && SEED.users.u_wren.coach).toBe(true)
  })
})

describe('special tags and Discover', () => {
  it('the special tags are the starter skills; discoverNeeds says what a drill lacks', async () => {
    const { SPECIAL_TAGS, SKILLS, discoverNeeds, inDiscover, isSpecialTag } = await import('../src/index.ts')
    expect([...SPECIAL_TAGS].sort()).toEqual(SKILLS.map((s) => s.id).sort())
    // Offered timing first, then musicality.
    expect(SKILLS.slice(0, 2).map((s) => s.id)).toEqual(['timing', 'musicality'])
    expect(isSpecialTag('#Frame')).toBe(true)
    expect(isSpecialTag('anchor')).toBe(false)
    const ok = { type: 'drill', url: 'https://youtu.be/x', text: 'x'.repeat(100), tags: ['anchor', 'timing'], visibility: 'public', discover: true }
    expect(discoverNeeds(ok)).toEqual([])
    expect(inDiscover(ok)).toBe(true)
    expect(discoverNeeds({ ...ok, tags: ['anchor'], url: undefined, text: ' '.repeat(120) })).toEqual(['tag', 'video', 'text'])
    expect(inDiscover({ ...ok, discover: false })).toBe(false)
    expect(inDiscover({ ...ok, visibility: 'private' })).toBe(false)
  })
})
