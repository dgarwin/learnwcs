// The old curriculum, turned into a few starter drills: each part's solo
// movement and solo dancing exercises, owned by the two stand-in coaches and
// public, so every new player can find them. Each part also becomes a
// published two-step starter circuit (move on purpose, then to music), and
// all the parts together make one longer "whole curriculum" circuit.
import { CircuitDoc, ItemDoc, SEED } from '@8bit/shared'
import { WEEKS } from './curriculum.ts'

export function starterItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = {}
  for (const w of WEEKS) {
    const base = { type: 'drill', tags: ['starter', `part-${w.n}`], inStudio: true, visibility: 'public', createdAt: SEED.now } as const
    out[`it_starter_p${w.n}_move`] = ItemDoc.parse({
      ...base,
      owner: { kind: 'user', id: 'u_wren' },
      title: `Part ${w.n}, ${w.title}: move on purpose`.slice(0, 100),
      text: w.soloMove,
      durationSec: 60,
    })
    out[`it_starter_p${w.n}_dance`] = ItemDoc.parse({
      ...base,
      owner: { kind: 'user', id: 'u_rio' },
      title: `Part ${w.n}, ${w.title}: now to music`.slice(0, 100),
      text: w.soloDance,
      durationSec: 60,
    })
  }
  return out
}

/** The starter circuits: one per part, plus the whole curriculum, owned by Coach Wren and published. */
export function starterCircuits(): Record<string, CircuitDoc> {
  const out: Record<string, CircuitDoc> = {}
  const all: { itemId: string; seconds: number }[] = []
  for (const w of WEEKS) {
    const steps = [
      { itemId: `it_starter_p${w.n}_move`, seconds: 60 },
      { itemId: `it_starter_p${w.n}_dance`, seconds: 60 },
    ]
    all.push(...steps)
    out[`ci_starter_p${w.n}`] = CircuitDoc.parse({
      owner: { kind: 'user', id: 'u_wren' },
      name: `Part ${w.n}: ${w.title}`.slice(0, 60),
      steps,
      published: true,
      totalSec: steps.reduce((t, x) => t + x.seconds, 0),
      createdAt: SEED.now,
    })
  }
  const steps = all.slice(0, 30)
  out.ci_starter_all = CircuitDoc.parse({
    owner: { kind: 'user', id: 'u_wren' },
    name: 'The whole starter curriculum',
    steps,
    published: true,
    totalSec: steps.reduce((t, x) => t + x.seconds, 0),
    createdAt: SEED.now,
  })
  return out
}
