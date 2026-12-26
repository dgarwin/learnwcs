// Starter content: the collections a new dancer picks from at sign-up
// ("Pick drills to start", STARTER_CATALOG below). Today they are four drill
// collections, one per curriculum part (the beat, first patterns, footwork,
// arms), each four public one-minute drills from Coach Wren: notice, move on
// purpose, now to music, and with a partner.
//
// This file is the source of truth, kept in git: POST /me/starter writes the
// collections a dancer picks, and their drills, to Firestore exactly as they
// are here, so a change here (merged and deployed) is what every new dancer
// gets. Every new dancer also gets the tutorial drill (TUTORIAL_ITEM),
// whatever they pick. To add a collection, add its drills to starterItems, the collection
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
/** The partner drill, one per role: what a lead's and a follow's collections end on. */
const ROLE_DRILLS = ['partner_lead', 'partner_follow'] as const

/** Leads and follows get their own collections. */
export type StarterRole = 'lead' | 'follow'
const ROLES: readonly StarterRole[] = ['lead', 'follow']

function drillText(p: (typeof PARTS)[number], kind: (typeof DRILLS)[number] | (typeof ROLE_DRILLS)[number]): { title: string; text: string } {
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
    case 'partner_lead':
      return { title: `${p.title}: leading`, text: p.leaderGame }
    case 'partner_follow':
      return { title: `${p.title}: following`, text: p.followerGame }
  }
}

/** The tutorial collection: how the app works, in five drills. Every new dancer gets it, whatever else they pick. */
export const TUTORIAL_CIRCUIT = 'ci_tutorial'
/** Its first drill: complete a drill. */
export const TUTORIAL_ITEM = 'it_tutorial'

const TUTORIAL: readonly { id: string; title: string; text: string }[] = [
  {
    id: TUTORIAL_ITEM,
    title: 'Tutorial 1: complete a drill',
    text: `This is a drill: a short thing to practice, with how to do it written here.

1. Read this. It's what you'll do.
2. Want to see yourself? Pick Record (film it, to watch after) or Delay (see yourself a few seconds late, like a mirror that lags), then start the camera. Videos stay on your phone. You can skip the camera.
3. Now try it: put on any song you like and walk to the beat for 8 counts. Small steps, one per beat.
4. Tap ✓ Mark completed. That goes on to the next drill; Skip leaves one out.

At the end of a practice, you say how each drill felt (Easy, Just right or Hard), and the app suggests what to practice next. Every day you practice counts on your leaderboards.`,
  },
  {
    id: 'it_tutorial_collection',
    title: 'Tutorial 2: make a collection',
    text: `A collection is drills you practice together, in order: a warm-up, what you're working on, a cool-down.

After this practice:
1. On Train, tap + Add collection.
2. Give it a name, then tap + Add drills and pick a few from your library.
3. Tap Save collection.

Next time, pick it on Start practice and it plays all its drills, one after another.

Tap ✓ Mark completed when you've read this.`,
  },
  {
    id: 'it_tutorial_share',
    title: 'Tutorial 3: share your drills',
    text: `Learned something in class? Make it a drill and share it with your dance friends.

1. In your Library, tap + Add drill: a name, how to do it, and a link (a video, a photo, a doc) if you have one.
2. Open any drill or collection and tap Share. You get a link to send in any chat.
3. Anyone with the link can try it, even without the app, and save it to theirs.

Sharing makes a drill public. You can make it private again from the drill.

Tap ✓ Mark completed when you've read this.`,
  },
  {
    id: 'it_tutorial_discover',
    title: 'Tutorial 4: discover drills',
    text: `Other dancers make drills and collections public. Find them, and copy the ones you like.

1. Open Discover (at the bottom of the screen).
2. Top drills, the ones most dancers saved, come first. Below them, the newest. Search by name or #tag.
3. Open one to read it or try it, then tap Save to my library: a copy, ready to practice.

Tap ✓ Mark completed when you've read this.`,
  },
  {
    id: 'it_tutorial_friend',
    title: 'Tutorial 5: add a friend',
    text: `Practice is more fun with friends: you see each other's studios, drills and practice days.

1. Open Friends and tap Share my dance card. Send the link, or show the QR code at a social.
2. Or scan a friend's dance card with your phone's camera.
3. Once they've made their dancer, you're friends, on both sides.

That's the tutorial. Tap ✓ Mark completed, and see you on the dance floor.`,
  },
]

export function tutorialItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = {}
  for (const t of TUTORIAL) {
    out[t.id] = {
      type: 'drill',
      owner: { kind: 'user', id: STARTER_OWNER },
      title: t.title,
      text: t.text,
      durationSec: 60,
      tags: ['tutorial'],
      inStudio: true,
      visibility: 'public',
      createdAt: STARTER_AT,
    }
  }
  return out
}

export function tutorialCircuit(): CircuitDoc {
  const steps = TUTORIAL.map((t) => ({ itemId: t.id, seconds: 60 }))
  return {
    owner: { kind: 'user', id: STARTER_OWNER },
    name: 'Tutorial: how 8 Bit WCS works',
    steps,
    published: true,
    visibility: 'public',
    totalSec: steps.reduce((n, x) => n + x.seconds, 0),
    createdAt: STARTER_AT,
  }
}

export function starterItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = tutorialItems()
  for (const p of PARTS) {
    for (const kind of [...DRILLS, ...ROLE_DRILLS]) {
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

/** The WSDC levels, in order, with their names. */
export const WSDC_LEVELS: readonly { id: Exclude<DancerLevel, 'social'>; label: string }[] = [
  { id: 'newcomer', label: 'Newcomer' },
  { id: 'novice', label: 'Novice' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'allstar', label: 'All-Star' },
  { id: 'champion', label: 'Champion' },
]

/** What a social dancer has danced before (asked on the first step). */
export type DanceExperience = 'social' | 'wcs' | 'solo' | 'none'

/** The experiences, in the order they're asked. */
export const DANCE_EXPERIENCES: readonly { id: DanceExperience; label: string; short: string }[] = [
  { id: 'social', label: 'Social dance', short: 'Social' },
  { id: 'wcs', label: 'West Coast Swing', short: 'WCS' },
  { id: 'solo', label: 'Solo dance', short: 'Solo' },
  { id: 'none', label: 'No dance experience', short: 'None' },
]

/** One collection a new dancer can pick at sign-up. */
export interface StarterCollection {
  /** The collection's id (circuits/{id}). */
  id: string
  name: string
  /** One line on what it's for, shown on the picker. */
  blurb: string
  /** Its drills (items/{id}), in order. */
  drills: readonly string[]
  /** Who it's suggested for: social dancers by experience, or competitors by level; leads or follows. */
  for: ({ experience: DanceExperience } | { level: Exclude<DancerLevel, 'social'> }) & { role: StarterRole }
}

/**
 * PLACEHOLDER matching until the real collections are written: which Learn
 * WCS part suits each social dancer's experience.
 */
const SOCIAL: readonly { experience: DanceExperience; part: number; blurb: string }[] = [
  { experience: 'none', part: 1, blurb: 'Feel the beat and move on purpose: where everything starts.' },
  { experience: 'solo', part: 3, blurb: 'Your first patterns: where your chest points, your partner goes.' },
  { experience: 'social', part: 4, blurb: 'Walks, triples, and making the up beat feel different.' },
  { experience: 'wcs', part: 5, blurb: 'Arm height, and passing under or beside your partner.' },
]

/**
 * The collections for leads and for follows: each Learn WCS part, and each
 * WSDC level (PLACEHOLDER), once per role. The solo drills are shared; each
 * ends on that role's partner drill.
 */
export function roleCircuits(): Record<string, CircuitDoc> {
  const out: Record<string, CircuitDoc> = {}
  const make = (name: string, items: string[]): CircuitDoc => {
    const steps = items.map((itemId) => ({ itemId, seconds: 60 }))
    return {
      owner: { kind: 'user', id: STARTER_OWNER },
      name: name.slice(0, 60),
      steps,
      published: true,
      visibility: 'public',
      totalSec: steps.reduce((t, x) => t + x.seconds, 0),
      createdAt: STARTER_AT,
    }
  }
  for (const role of ROLES) {
    PARTS.forEach((p, i) => {
      const d = (k: string) => `it_starter_p${p.n}_${k}`
      out[`ci_starter_p${p.n}_${role}`] = make(`Learn WCS ${i + 1}: ${p.title} (${role})`, [d('notice'), d('move'), d('dance'), d(`partner_${role}`)])
    })
    for (const l of WSDC_LEVELS) {
      out[`ci_starter_${l.id}_${role}`] = make(`${l.label} comp prep, ${role} (placeholder)`, ['it_starter_p1_notice', 'it_starter_p4_dance', 'it_starter_p3_move', `it_starter_p5_partner_${role}`])
    }
  }
  return out
}

/** Every starter collection there is (older ones too, which people still have), by id. */
export function allStarterCircuits(): Record<string, CircuitDoc> {
  return { ...starterCircuits(), ...levelCircuits(), ...roleCircuits(), [TUTORIAL_CIRCUIT]: tutorialCircuit() }
}

/**
 * The twenty collections a new dancer picks from: for social dancers (by
 * experience) and for competitors (by WSDC level, placeholders for now),
 * each once for leads and once for follows. Built from the drills above.
 */
export const STARTER_CATALOG: readonly StarterCollection[] = (() => {
  const circuits = roleCircuits()
  const out: StarterCollection[] = []
  for (const role of ROLES) {
    for (const { id: experience } of DANCE_EXPERIENCES) {
      const m = SOCIAL.find((x) => x.experience === experience)!
      const id = `ci_starter_p${m.part}_${role}`
      out.push({ id, name: circuits[id].name, blurb: m.blurb, drills: circuits[id].steps.map((x) => x.itemId), for: { experience, role } })
    }
  }
  for (const role of ROLES) {
    for (const l of WSDC_LEVELS) {
      const id = `ci_starter_${l.id}_${role}`
      out.push({ id, name: circuits[id].name, blurb: `For ${l.label} ${role}s. Real drills coming soon.`, drills: circuits[id].steps.map((x) => x.itemId), for: { level: l.id, role } })
    }
  }
  return out
})()

/** The collections suggested (ticked) for a dancer: by level for a competitor, else by experience (none said: the first steps); a lead's, a follow's, or both. */
export function starterSuggest(d: { level?: DancerLevel; experience?: DanceExperience; role?: 'lead' | 'follow' | 'both' }): string[] {
  const roles = d.role === 'lead' || d.role === 'follow' ? [d.role] : ROLES
  const fits = (c: StarterCollection) => d.level && d.level !== 'social'
    ? 'level' in c.for && c.for.level === d.level
    : 'experience' in c.for && c.for.experience === (d.experience ?? 'none')
  return roles.map((role) => (STARTER_CATALOG.find((c) => c.for.role === role && fits(c)) ?? STARTER_CATALOG[0]).id)
}

/** The drills and collections that picking these collections adds: always the tutorial, then theirs. Unknown ids are left out. */
export function starterPick(collections: readonly string[]): { items: string[]; circuits: string[] } {
  const all = allStarterCircuits()
  const ids = [TUTORIAL_CIRCUIT, ...new Set(collections.filter((id) => id !== TUTORIAL_CIRCUIT && all[id]))]
  return { items: [...new Set(ids.flatMap((id) => all[id].steps.map((x) => x.itemId)))], circuits: ids }
}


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
