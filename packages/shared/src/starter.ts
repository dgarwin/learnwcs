// Starter content: the collections a new dancer picks from at sign-up
// ("Pick drills to start", STARTER_CATALOG below). Today they are four drill
// collections, one per curriculum part (the beat, first patterns, footwork,
// arms), each four public one-minute drills from Coach Wren: notice, move on
// purpose, now to music, and with a partner.
//
// This file is the source of truth, kept in git: POST /me/starter writes the
// collections a dancer picks, and their drills, to Firestore exactly as they
// are here, so a change here (merged and deployed) is what every new dancer
// gets. To add a collection, add its drills to starterItems, the collection
// to starterCircuits, and an entry to STARTER_CATALOG.
//
// The curriculum itself lives in scripts/seed/curriculum.ts. PARTS copies the
// few fields the starter drills need from it, so the api (which adds starter
// content at sign-up, writing it first on a project that doesn't have it yet),
// the fake client's SEED and the emulator seed all share one list;
// packages/shared/test/starter.test.ts keeps PARTS equal to the curriculum.
import type { CircuitDoc, DancerLevel, ItemDoc } from './types.ts'

/** When the starter content was made: before the seed's "now", so it never shows as news. */
export const STARTER_AT = '2026-10-25T12:00:00.000Z'

/** Who owns the starter content: the house coach. */
export const STARTER_OWNER = 'u_wren'

/** The curriculum parts (scripts/seed/curriculum.ts WEEKS) the four circuits teach, in order. */
export const STARTER_WEEKS = [1, 3, 4, 5] as const

/** The fields of those parts the starter drills use. */
export const PARTS: readonly {
  n: number
  title: string
  yours: string
  feel: readonly string[]
  soloMove: string
  soloDance: string
  leaderGame: string
  followerGame: string
}[] = [
  {
    n: 1,
    title: 'Dance Fundamentals',
    yours: 'your body',
    feel: ['heavy', 'light', 'tall', 'wobbly', 'loose', 'stiff', 'warm', 'buzzy', 'calm', 'grounded'],
    soloMove: 'Walk around your space. Speed up, slow down, turn, stop, start again. Decide each change before you make it.',
    soloDance: 'Keep walking. Sink a little on each down beat and rise a little on each up beat.',
    leaderGame: 'Take yourself and your partner for a comfortable trip along the slot, initiating movement on down beats.',
    followerGame: 'Keep moving comfortably until you feel your partner change something. Then change with them.',
  },
  {
    n: 3,
    title: 'Our First Patterns',
    yours: 'your torso',
    feel: ['tall', 'twisted', 'open', 'closed', 'tight', 'soft', 'leaning', 'centered', 'wide', 'steady'],
    soloMove: 'Walk a straight line. Point your chest left, then right, then back to center, and let your feet follow your chest.',
    soloDance: 'Walk your line to the music. Change where your chest points only on a down beat.',
    leaderGame: 'Send your partner to your left, to your right, and toward you. Use your body, not your arms.',
    followerGame: 'Keep traveling down the slot and take whichever path your partner leaves open: past their left, past their right, or in and back out.',
  },
  {
    n: 4,
    title: 'West Coast Swing Footwork',
    yours: 'your feet',
    feel: ['heavy', 'light', 'flat', 'springy', 'quiet', 'quick', 'slow', 'rooted', 'sticky', 'sure'],
    soloMove: 'Step in place at a steady speed. Fit two steps into a slow “one, two”. Then three. Then four.',
    soloDance: 'Step to the music: walks, then quads, then triples. Make the up beat feel different from the down beat.',
    leaderGame: 'Change your own step speed and see if your partner’s changes with it.',
    followerGame: 'Match your partner’s step speed. Keep the speed you have until you feel theirs change.',
  },
  {
    n: 5,
    title: 'Using Your Arms',
    yours: 'your arms',
    feel: ['heavy', 'floppy', 'toned', 'stretched', 'tense', 'loose', 'long', 'springy', 'quiet', 'ready'],
    soloMove: 'Lift one hand high, above your head, then lower it to your waist. Keep your shoulders down. Swap arms.',
    soloDance: 'Walk to the music. Change your arm height only on a down beat.',
    leaderGame: 'Send your partner left, right and toward you again, this time changing your arm height.',
    followerGame: 'Keep traveling down the slot. If your joined hands go high, pass under them. If they stay low, pass beside them.',
  },
]

const DRILLS = ['notice', 'move', 'dance', 'partner'] as const

function drillText(p: (typeof PARTS)[number], kind: (typeof DRILLS)[number]): { title: string; text: string } {
  switch (kind) {
    case 'notice':
      return {
        title: `${p.title}: notice`,
        text: `Stand still for a few breaths. Notice ${p.yours}. Pick a word for how it feels: ${p.feel.slice(0, 5).join(', ')}…`,
      }
    case 'move':
      return { title: `${p.title}: move on purpose`, text: p.soloMove }
    case 'dance':
      return { title: `${p.title}: now to music`, text: p.soloDance }
    case 'partner':
      return { title: `${p.title}: with a partner`, text: `Leaders: ${p.leaderGame} Followers: ${p.followerGame}` }
  }
}

export function starterItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = {}
  for (const p of PARTS) {
    for (const kind of DRILLS) {
      const { title, text } = drillText(p, kind)
      out[`it_starter_p${p.n}_${kind}`] = {
        type: 'drill',
        owner: { kind: 'user', id: STARTER_OWNER },
        title: title.slice(0, 100),
        text: text.slice(0, 2000),
        durationSec: 60,
        tags: ['starter', `part-${p.n}`],
        inStudio: true,
        visibility: 'public',
        createdAt: STARTER_AT,
      }
    }
  }
  return out
}

/** The four "Learn WCS" circuits, owned by the house coach and published. */
export function starterCircuits(): Record<string, CircuitDoc> {
  const out: Record<string, CircuitDoc> = {}
  PARTS.forEach((p, i) => {
    const steps = DRILLS.map((kind) => ({ itemId: `it_starter_p${p.n}_${kind}`, seconds: 60 }))
    out[`ci_starter_p${p.n}`] = {
      owner: { kind: 'user', id: STARTER_OWNER },
      name: `Learn WCS ${i + 1}: ${p.title}`.slice(0, 60),
      steps,
      published: true,
      visibility: 'public',
      totalSec: steps.reduce((t, x) => t + x.seconds, 0),
      createdAt: STARTER_AT,
    }
  })
  return out
}

/**
 * What a player who wants to learn gets at sign-up (POST /me/starter, and the
 * fake client's addStarter): these items and circuits in their library.
 */
export const STARTER = {
  items: Object.keys(starterItems()),
  circuits: Object.keys(starterCircuits()),
} as const

/** One collection a new dancer can pick at sign-up. */
export interface StarterCollection {
  /** The collection's id (circuits/{id}). */
  id: string
  name: string
  /** One line on what it's for, shown on the picker. */
  blurb: string
  /** Its drills (items/{id}), in order. */
  drills: readonly string[]
}

const BLURBS: Record<number, string> = {
  1: 'Feel the beat and move on purpose: where everything starts.',
  3: 'Your first patterns: where your chest points, your partner goes.',
  4: 'Walks, triples, and making the up beat feel different.',
  5: 'Arm height, and passing under or beside your partner.',
}

/** What a new dancer picks from, in this order. */
export const STARTER_CATALOG: readonly StarterCollection[] = Object.entries(starterCircuits()).map(([id, c], i) => ({
  id,
  name: c.name,
  blurb: BLURBS[PARTS[i].n],
  drills: c.steps.map((s) => s.itemId),
}))

/** Picked for them until they change it: the first one. */
export const STARTER_DEFAULT: readonly string[] = [STARTER_CATALOG[0].id]

/** The drills and collections that picking these collections adds; unknown ids are left out. */
export function starterPick(collections: readonly string[]): { items: string[]; circuits: string[] } {
  const picked = STARTER_CATALOG.filter((c) => collections.includes(c.id))
  return { items: [...new Set(picked.flatMap((c) => c.drills))], circuits: picked.map((c) => c.id) }
}

/** The WSDC levels, in order, with their names. */
export const WSDC_LEVELS: readonly { id: Exclude<DancerLevel, 'social'>; label: string }[] = [
  { id: 'newcomer', label: 'Newcomer' },
  { id: 'novice', label: 'Novice' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'allstar', label: 'All-Star' },
  { id: 'champion', label: 'Champion' },
]

/**
 * PLACEHOLDER content: one starting circuit per WSDC level for competitors,
 * built from the starter drills until the real level circuits are written.
 * Social dancers (and anyone who doesn't say) get the four Learn WCS circuits.
 */
export function levelCircuits(): Record<string, CircuitDoc> {
  const out: Record<string, CircuitDoc> = {}
  const pick = ['it_starter_p1_notice', 'it_starter_p4_dance', 'it_starter_p3_move', 'it_starter_p5_partner']
  for (const l of WSDC_LEVELS) {
    const steps = pick.map((itemId) => ({ itemId, seconds: 60 }))
    out[`ci_starter_${l.id}`] = {
      owner: { kind: 'user', id: STARTER_OWNER },
      name: `${l.label} comp prep (placeholder)`.slice(0, 60),
      steps,
      published: true,
      visibility: 'public',
      totalSec: steps.reduce((t, x) => t + x.seconds, 0),
      createdAt: STARTER_AT,
    }
  }
  return out
}

/** The circuits a new player starts with: their level's circuit for competitors, else the Learn WCS four. */
export function starterCircuitIds(level?: DancerLevel): string[] {
  return level && level !== 'social' ? [`ci_starter_${level}`] : [...STARTER.circuits]
}
