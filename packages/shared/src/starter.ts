// Starter content for every new player: each curriculum part's solo movement
// and solo dancing exercises as public drills (owned by the two stand-in
// coaches), each part as a published two-step circuit (move on purpose, then
// to music), and all the parts together as one longer circuit.
//
// The curriculum itself lives in scripts/seed/curriculum.ts. PARTS copies the
// few fields the starter drills need from it, so the api (which adds starter
// content at sign-up), the fake client's SEED and the emulator seed all share
// one list; packages/shared/test/starter.test.ts keeps PARTS equal to the
// curriculum.
import type { CircuitDoc, ItemDoc } from './types.ts'

/** When the starter content was made: before the seed's "now", so it never shows as news. */
export const STARTER_AT = '2026-10-25T12:00:00.000Z'

/** The fields of each curriculum part (scripts/seed/curriculum.ts WEEKS) the starter drills use. */
export const PARTS: readonly { n: number; title: string; soloMove: string; soloDance: string }[] = [
  {
    n: 1,
    title: 'Dance Fundamentals',
    soloMove: 'Walk around your space. Speed up, slow down, turn, stop, start again. Decide each change before you make it.',
    soloDance: 'Keep walking. Sink a little on each down beat and rise a little on each up beat.',
  },
  {
    n: 2,
    title: 'Partner Dance Fundamentals',
    soloMove: 'Walk around your space. Speed up, slow down, turn, stop, start again. Decide each change before you make it.',
    soloDance: 'Keep walking. Sink a little on each down beat and rise a little on each up beat.',
  },
  {
    n: 3,
    title: 'Our First Patterns',
    soloMove: 'Walk a straight line. Point your chest left, then right, then back to center, and let your feet follow your chest.',
    soloDance: 'Walk your line to the music. Change where your chest points only on a down beat.',
  },
  {
    n: 4,
    title: 'West Coast Swing Footwork',
    soloMove: 'Step in place at a steady speed. Fit two steps into a slow “one, two”. Then three. Then four.',
    soloDance: 'Step to the music: walks, then quads, then triples. Make the up beat feel different from the down beat.',
  },
  {
    n: 5,
    title: 'Using Your Arms',
    soloMove: 'Lift one hand high, above your head, then lower it to your waist. Keep your shoulders down. Swap arms.',
    soloDance: 'Walk to the music. Change your arm height only on a down beat.',
  },
]

export function starterItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = {}
  for (const w of PARTS) {
    const base = { type: 'drill', tags: ['starter', `part-${w.n}`], inStudio: true, visibility: 'public', createdAt: STARTER_AT } as const
    out[`it_starter_p${w.n}_move`] = {
      ...base,
      tags: [...base.tags],
      owner: { kind: 'user', id: 'u_wren' },
      title: `Part ${w.n}, ${w.title}: move on purpose`.slice(0, 100),
      text: w.soloMove,
      durationSec: 60,
    }
    out[`it_starter_p${w.n}_dance`] = {
      ...base,
      tags: [...base.tags],
      owner: { kind: 'user', id: 'u_rio' },
      title: `Part ${w.n}, ${w.title}: now to music`.slice(0, 100),
      text: w.soloDance,
      durationSec: 60,
    }
  }
  return out
}

/** The starter circuits: one per part, plus the whole curriculum, owned by Coach Wren and published. */
export function starterCircuits(): Record<string, CircuitDoc> {
  const out: Record<string, CircuitDoc> = {}
  const all: { itemId: string; seconds: number }[] = []
  for (const w of PARTS) {
    const steps = [
      { itemId: `it_starter_p${w.n}_move`, seconds: 60 },
      { itemId: `it_starter_p${w.n}_dance`, seconds: 60 },
    ]
    all.push(...steps)
    out[`ci_starter_p${w.n}`] = {
      owner: { kind: 'user', id: 'u_wren' },
      name: `Part ${w.n}: ${w.title}`.slice(0, 60),
      steps,
      published: true,
      totalSec: steps.reduce((t, x) => t + x.seconds, 0),
      createdAt: STARTER_AT,
    }
  }
  const steps = all.slice(0, 30)
  out.ci_starter_all = {
    owner: { kind: 'user', id: 'u_wren' },
    name: 'The whole starter curriculum',
    steps,
    published: true,
    totalSec: steps.reduce((t, x) => t + x.seconds, 0),
    createdAt: STARTER_AT,
  }
  return out
}

/**
 * What a new player gets at sign-up (POST /me/starter, and the fake client's
 * first saveMe): these items and circuits in their library, and the items
 * enrolled in smart drills.
 */
export const STARTER = {
  items: Object.keys(starterItems()),
  circuits: Object.keys(starterCircuits()),
} as const
