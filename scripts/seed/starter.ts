// The old curriculum, turned into a few starter drills: each part's solo
// movement and solo dancing exercises, owned by the two stand-in coaches and
// public, so every new player can find them.
import { ItemDoc, SEED } from '@8bit/shared'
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
