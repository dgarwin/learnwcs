// Starter content. At sign-up ("Pick drills to start") a new dancer, at any
// level, picks from ten drills (STARTER_DRILLS): two each for frame,
// acceleration, timing, musicality and character. Everyone also gets the
// tutorial collection. Both are public and owned by Coach Wren.
//
// This file is the source of truth, kept in git: POST /me/starter writes what
// a dancer picks to Firestore exactly as it is here, so a change here (merged
// and deployed) is what every new dancer gets. To add a drill, add it to
// STARTER_DRILLS.
//
// The older "Learn WCS" collections below (starterCircuits, levelCircuits,
// roleCircuits) aren't offered any more, but dancers who picked them still
// have them, so they stay written the same way.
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

/** The five skills the starter drills train, in the order they're offered. */
export const SKILLS = [
  { id: 'frame', label: 'Frame' },
  { id: 'acceleration', label: 'Acceleration' },
  { id: 'timing', label: 'Timing' },
  { id: 'musicality', label: 'Musicality' },
  { id: 'character', label: 'Character' },
] as const
export type Skill = (typeof SKILLS)[number]['id']

/** One drill a new dancer can pick at sign-up: two for each skill. */
export interface StarterDrill {
  /** items/{id} */
  id: string
  skill: Skill
  /** Which part of the skill, as the picker shows it: "Stretch". */
  part: string
  title: string
  /** One line on what it's for, shown on the picker. */
  blurb: string
  /** What to get better at: the drill's Objective. */
  objective: string
  text: string
}

/**
 * The ten starter drills, for every level: solo first, then with a partner,
 * leads and follows each told their part. Written from the L1 curriculum's
 * drills (wall sit, wall push-ups, drive and brake steps, boom/tick, triples).
 */
export const STARTER_DRILLS: readonly StarterDrill[] = [
  {
    id: 'it_skill_frame_stretch', skill: 'frame', part: 'Stretch', title: 'Frame: stretch',
    blurb: 'Sit back into a steady frame, solo against a wall, then with a partner.',
    objective: 'Hold a steady frame while you sit back into stretch, so your partner can feel you through your arms.',
    text: `Stretch is where West Coast Swing starts and ends: two dancers gently pulling away from each other through a steady frame.

Solo, wall sit: stand with your back to a wall, feet a small step out. Breathe in. As you breathe out, press through your feet to bring your hips and belly button back to the wall. Lift your arms as if holding a tray at your waist: shoulders down, elbows soft, a drink in your hands you don't want to spill.

With a partner: hold hands in that tray frame. Both breathe in, then on the out-breath sit back away from each other through your feet, like the wall sit. Find the point where you could hold each other up.
Leads: shift your weight from foot to foot and take your follow with you, without your arms changing shape.
Follows: rest on the lead's frame and keep yours; let your feet do the pulling.

Three times. The pull comes from your body and feet, never from tight arms.`,
  },
  {
    id: 'it_skill_frame_compression', skill: 'frame', part: 'Compression', title: 'Frame: compression',
    blurb: 'Press toward each other, gently and clearly, from wall push-ups to a push.',
    objective: 'Take in your partner’s energy through a firm frame and give it back, without your arms collapsing.',
    text: `Compression is stretch's opposite: you press gently toward each other, as in a push (sugar push).

Solo, wall push-ups at hip height (a counter works too): breathe in, then lower toward the wall on the out-breath, your body in one line. Hold, breathe in, and push from your feet to come back up. Arrive softly: don't crash into the wall.

With a partner, both hands joined, starting in stretch. Count it:
1: stretch. 2: the lead invites the follow in.
3, 4: compress, like the wall push-up.
5, 6: both push back out to stretch.
Leads: make it a bit bigger to invite it. Follows: answer with a smaller version.

Clear, but gentle: arms stay toned, the press comes from your core and feet.`,
  },
  {
    id: 'it_skill_accel_linear', skill: 'acceleration', part: 'Linear', title: 'Acceleration: linear',
    blurb: 'Drive steps speed you up, brake steps slow you down, along the slot.',
    objective: 'Speed up and slow down along the slot smoothly, from your feet and core, not your arms.',
    text: `Moving down the slot means speeding up and slowing down, on purpose. Drive steps add speed; brake steps take it away.

Solo: walk to music. Imagine pulling a heavy sled: that's a drive step, pushing from the ball of your back foot. Now imagine slowing a rolling cart: that's a brake, rolling through your heel. Walk 4 drives, then 4 brakes, forward, then backward. Then switch from forward to backward mid-stream.

With a partner, in a left side pass:
Leads drive on 1 and steer on 2 while the follow brakes.
Follows: brake on 1 and 2 (let yourself be invited, don't run), then drive as you pass on 3, while the lead brakes.
That drive against the brake is what makes the stretch at the end.`,
  },
  {
    id: 'it_skill_accel_rotational', skill: 'acceleration', part: 'Rotational', title: 'Acceleration: rotational',
    blurb: 'Turns get their speed from your feet and hips, not your arms.',
    objective: 'Turn with control: build rotation from your core and stop cleanly where you meant to.',
    text: `Turns get their speed from your body, not your arms.

Solo: stand with your feet shoulder width apart. Turn to look one way, then the other, pushing from foot to foot and through your hips, not your shoulders. Then walk to music and turn corners: speed a turn up, then slow one down.

With a partner, from stretch: breathe in and sit back. On 2 the lead invites the follow to turn to their right; straighten out on 3 & 4, 5 & 6.
Follows: hold your frame steady so the turn goes through your whole body.
Leads: invite with your body and keep the connection level; don't crank the arm.

Start slow and small, then let it get bigger.`,
  },
  {
    id: 'it_skill_timing_initiation', skill: 'timing', part: 'Initiation', title: 'Timing: initiation',
    blurb: 'Every pattern starts on 1, from the lead’s body; the follow waits for it.',
    objective: 'Start each pattern on time, with the lead’s initiation and the follow’s response on the same count.',
    text: `Every pattern starts on 1, from the lead's body, and the follow answers it. Not before.

Leads: from stretch, start each pattern with your body: a small step back on 1 that invites, before your arm does anything. Do 3 starts in a row and check: did my body move before my hand?

Follows: wait in your stretch until you feel the invitation, then go. Don't guess the pattern. If nothing comes, stay in your stretch.

Together: leads choose a left side pass or a right side under, in any order; follows wait and follow. After a song, talk: could you tell which one was asked for? Was the answer clear?`,
  },
  {
    id: 'it_skill_timing_prep', skill: 'timing', part: 'Prep', title: 'Timing: prep',
    blurb: 'The small wind-up before a turn: a hint for your partner, ready for your body.',
    objective: 'Prepare a turn early and clearly, so it starts on time and doesn’t surprise your partner.',
    text: `A prep is the small move just before a turn: it winds your body up and tells your partner what's coming.

Solo: before a turn, coil a little the other way on the count before (the 6, or the &), then turn. Try a right turn: prep on 6, turn on 1 and 2, settle by 3. Then try it without the prep, and feel the difference.

With a partner, in a right side under:
Leads: on 2, prep with a small turn of your body and lift the joined hand, like looking at your watch.
Follows: feel the prep, turn as you pass on 3 and 4, and end back in stretch on 5 & 6.

A prep is a hint, not a yank: small, and on time.`,
  },
  {
    id: 'it_skill_music_swing', skill: 'musicality', part: 'In and out of swing', title: 'Musicality: entering and exiting swing',
    blurb: 'Move in and out of swung rhythm on the phrase: walks, then triples, then back.',
    objective: 'Hear when the music swings, and move into and out of swung rhythm with it.',
    text: `Music breaks, builds and changes. Practice moving into swung rhythm and back out of it, on purpose.

Solo: put on a song. Walk the beat, boom/tick (down, up), for 8 counts. Then swing it for 8: walk, walk, triple step, triple step. Change only at the start of a phrase (the 1 after an 8). Then the other way: from triples back to walks. When the music breaks, stop, and come back in on the next 1.

With a partner, in stretch: walk in place together on boom/tick. At the top of a phrase, go into the swung 6 count together. When the music breaks, go back to walks.
Leads: give the cue with your body, a beat early, so it's clear when you'll change.
Follows: keep the rhythm you have until you feel the change, then join it on the 1.

Listen for the phrase: it tells you when to enter and when to leave.`,
  },
  {
    id: 'it_skill_music_patterns', skill: 'musicality', part: 'Through patterns', title: 'Musicality: dancing through patterns',
    blurb: 'Keep the music going through the patterns, with no pauses between them.',
    objective: 'Keep dancing to the music through a pattern, rather than just running the steps.',
    text: `Patterns are words; the dance is the sentence. Keep the rhythm going through them, with no pause between one and the next.

The loop: left side pass, right side under, push, right side torque turn to closed, left side pass from closed. Dance it to a whole song without stopping. If you get lost, keep your rhythm and catch the next 1.

Leads: think of the next pattern while you dance this one.
Follows: keep traveling down the slot and wait for each lead; the lead may change the order.

Then the final boss: leads lead any order they like, and follows follow what they feel.`,
  },
  {
    id: 'it_skill_char_swung', skill: 'character', part: 'Swung timing', title: 'Character: swung timing',
    blurb: 'Swing isn’t even: draw out the up beat, and land the next beat full.',
    objective: 'Make your rhythm swing: a long beat and a short one, not even steps.',
    text: `Swing rhythm isn't even: the up beat (the tick) is drawn out and the & lands late and quick. That's what makes WCS feel like swing.

Solo: tap your feet to a song, on the down beat (boom) and the up beat (tick). Then clap it, then hip slap it. Now say it as you walk: "one, two, three-a-four, five-a-six", the "a" short and late.

Walk it: walks on 1 and 2, triples on 3 & 4 and 5 & 6. Exaggerate the swing until it feels lazy, then bring it back to just right.

With a partner, in stretch: do it in place together, so you're both in the same swing.
Leads: keep the swing in your body even when you're only walking.
Follows: match the lead's swing, and keep it through the turns.`,
  },
  {
    id: 'it_skill_char_triples', skill: 'character', part: 'Triple steps', title: 'Character: triple steps',
    blurb: 'Three small steps in two beats, under your body: what makes it look like WCS.',
    objective: 'Make your triple steps clear and grounded, with the rhythm and style you choose.',
    text: `A triple is three steps in two beats: 3 & 4, 5 & 6. Clean triples make the dance look like West Coast Swing.

Solo: triple in place with small steps under your body, rolling through each foot: ball, flat. Knees soft, head still. Then walk, walk, triple, triple across the room, forward and backward.

Most dancers rush the &: keep it swung (late), and land the 4 and the 6 full, with your weight on them.

With a partner, in a left side pass: the triple on 3 & 4 is where you pass each other; the triple on 5 & 6 is where you settle back into stretch.
Leads: keep your triples small, so you're ready to lead the next pattern.
Follows: keep yours traveling down the slot, all the way to the end.`,
  },
]

/** The starter drills as items, owned by the house coach and public. */
export function skillItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = {}
  for (const d of STARTER_DRILLS) {
    out[d.id] = {
      type: 'drill',
      owner: { kind: 'user', id: STARTER_OWNER },
      title: d.title.slice(0, 100),
      objective: d.objective.slice(0, 300),
      text: d.text.slice(0, 2000),
      durationSec: 60,
      tags: ['starter', d.skill],
      inStudio: true,
      visibility: 'public',
      createdAt: STARTER_AT,
    }
  }
  return out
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
    name: 'Tutorial: how WCS Trainer works',
    steps,
    published: true,
    visibility: 'public',
    totalSec: steps.reduce((n, x) => n + x.seconds, 0),
    createdAt: STARTER_AT,
  }
}

export function starterItems(): Record<string, ItemDoc> {
  const out: Record<string, ItemDoc> = { ...tutorialItems(), ...skillItems() }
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

/**
 * Older: the collections for leads and for follows, offered until the starter
 * drills replaced them: each Learn WCS part, and each WSDC level, once per role. The solo drills are shared; each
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
 * What a pick at sign-up adds: always the tutorial, then the starter drills
 * picked, and any older starter collections an older app asked for, with
 * their drills. Unknown ids are left out.
 */
export function starterPick(collections: readonly string[], drills: readonly string[] = []): { items: string[]; circuits: string[] } {
  const all = allStarterCircuits()
  const ids = [TUTORIAL_CIRCUIT, ...new Set(collections.filter((id) => id !== TUTORIAL_CIRCUIT && all[id]))]
  const known = new Set(STARTER_DRILLS.map((d) => d.id))
  const picked = drills.filter((id) => known.has(id))
  return { items: [...new Set([...ids.flatMap((id) => all[id].steps.map((x) => x.itemId)), ...picked])], circuits: ids }
}


/**
 * Older: one starting circuit per WSDC level for competitors, from before
 * the starter drills. Still written for dancers who have them.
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
