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

/** The five skills the starter drills train, in the order they're offered. Their ids are the special tags (discover.ts SPECIAL_TAGS). */
export const SKILLS = [
  { id: 'frame', label: 'Frame' },
  { id: 'movement', label: 'Movement' },
  { id: 'timing', label: 'Timing' },
  { id: 'musicality', label: 'Musicality' },
  { id: 'style', label: 'Style' },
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
    id: 'it_skill_accel_linear', skill: 'movement', part: 'Linear', title: 'Movement: linear',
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
    id: 'it_skill_accel_rotational', skill: 'movement', part: 'Rotational', title: 'Movement: rotational',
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
    id: 'it_skill_timing_initiation', skill: 'timing', part: 'Acceleration', title: 'Timing: acceleration',
    blurb: 'Leave the anchor slow and build speed: the start of each pattern accelerates.',
    objective: 'Start each pattern from stillness and build speed through it, instead of jumping straight to full speed.',
    text: `Every pattern starts from stillness, the anchor or the stretch, and builds speed. Leaving slowly and accelerating is what makes WCS feel smooth, not jerky.

Solo: from your anchor, walk forward on 1 and 2. Make the first step small and slow, and the second longer and faster, as if you're rolling downhill. Do it 8 times. Then try leaving at full speed, and feel how sudden it looks.

Leads: start the acceleration from your body on 1, then let your arm follow. Do 3 starts in a row and check: did I build speed, or snap?

Follows: let the lead's acceleration pull you; don't leave before you feel it, and don't rush ahead of it.

Together: left side passes and sugar pushes, one after another. Each one leaves slow and builds. After a song, talk: did the starts feel smooth?`,
  },
  {
    id: 'it_skill_timing_prep', skill: 'timing', part: 'Settle', title: 'Timing: settle',
    blurb: 'Land the end of each pattern: slow down into the anchor and arrive, on time.',
    objective: 'Finish each pattern by slowing down and settling into the anchor, on 5 & 6, before the next one starts.',
    text: `What accelerates has to settle. At the end of each pattern you slow down, land in your anchor, and arrive, ready for the next 1.

Solo: walk forward on 1 and 2, triple on 3 & 4, then settle into an anchor on 5 & 6: small steps, weight back, knees soft. Let your speed die away across the anchor, so you're still by the 6, not still moving.

Check: could you stop dead on the 6 without falling forward? If not, you didn't settle.

With a partner, in a left side pass:
Leads: settle with your body on 5 & 6; don't start the next pattern until you've arrived.
Follows: travel to the end of the slot, then settle into stretch. Don't stop early, and don't carry on past it.

Accelerate out, settle in: dance a whole song with only those two in mind.`,
  },
  {
    id: 'it_skill_music_swing', skill: 'musicality', part: 'Micro', title: 'Musicality: micro',
    blurb: 'Small things in the music, a hit, a break, a sound: show them in your body.',
    objective: 'Hear the small details in the music, accents, breaks and sounds, and show them in your dancing.',
    text: `Micro musicality is the small stuff: a drum hit, a break, a vocal run, a sound that stretches. You catch it in your body, often in less than a beat.

Solo: put on a song and listen for one sound only, say the snare. Walk the beat, and every time it hits, show it: a sharp stop, a hip, a shoulder. Then pick a sound that stretches, like a held note, and stretch with it: slow a step, or hold a pose.

Try both: sharp for hits, smooth for long sounds. Keep your rhythm going between them.

With a partner, in stretch or in an anchor:
Leads: leave room in the pattern for the follow to play; you don't have to show every hit yourself.
Follows: when you hear a hit, show it, then come back to the rhythm. Keep the connection while you play.

Small is fine: one clear hit beats five sloppy ones.`,
  },
  {
    id: 'it_skill_music_patterns', skill: 'musicality', part: 'Macro', title: 'Musicality: macro',
    blurb: 'The big shape of a song: phrases, builds, breaks. Fit your dancing to them.',
    objective: 'Hear the big shape of the music, phrases, builds and breaks, and fit your patterns and energy to it.',
    text: `Macro musicality is the big picture: phrases of 8, sections, the build before a chorus, the break. You match where you are in the song, not just the beat.

Solo: put on a song and count the phrases: 1 to 8, over and over. Clap on every 1 of a new phrase. Then mark the sections: where does it build, where does it break, where does the chorus hit?

Dance it: small, quiet steps in the verse, bigger in the chorus. On a break, stop, and come back in on the next phrase.

With a partner:
Leads: start a new pattern at the top of a phrase, and save the big patterns for the big parts of the song.
Follows: match the energy you feel: smaller when it's quiet, bigger when it builds.

Then dance a whole song and talk after: did we dance the song, or just the steps?`,
  },
  {
    id: 'it_skill_char_swung', skill: 'style', part: 'Swing', title: 'Style: swing',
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
    id: 'it_skill_char_triples', skill: 'style', part: 'Non-Swing', title: 'Style: non-swing',
    blurb: 'Not all music swings: dance even rhythm to even music, with walks and straight triples.',
    objective: 'Dance to music that doesn’t swing, with even rhythm, straight triples or walks in place of swung triples.',
    text: `A lot of WCS music doesn't swing: pop, R&B, lyrical. The beats are even, and swung triples fight it. Match the music instead.

Solo: put on a song with even beats. Walk it, 1, 2, 3, 4, all the same length. Then triple, but straight: 3 and 4, with all three steps even. Then swap the triples for walks: walk, walk, walk, walk, smooth and continuous, like gliding.

Back and forth: one phrase with swung triples, one with straight ones. Feel which fits the song.

With a partner, in a left side pass:
Leads: keep it smooth and even; let the connection stretch slowly rather than snapping.
Follows: walk through your triples if the music asks for it, and keep traveling down the slot.

Listen first, then choose: swing it, or don't.`,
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

/** The tutorial collection: the key parts of a drill, in three drills. Every new dancer gets it, whatever else they pick. */
export const TUTORIAL_CIRCUIT = 'ci_tutorial'
/** Its first drill: a training session. */
export const TUTORIAL_ITEM = 'it_tutorial'
/** Its second: record yourself, or watch yourself on a delay. */
export const TUTORIAL_CAMERA = 'it_tutorial_camera'
/** Its last: say how hard each drill was. */
export const TUTORIAL_RATE = 'it_tutorial_rate'

/** Where the tutorial clips are: recorded from the app (scripts/landing/clips.mjs) and served with it. */
export const TUTORIAL_CLIPS = 'https://trainwcs.com/landing/'

// Each tutorial drill is a short clip of doing it in the app, and a few lines.
const TUTORIAL: readonly { id: string; title: string; clip: string; text: string }[] = [
  {
    id: TUTORIAL_ITEM,
    title: 'Tutorial 1: a training session',
    clip: 'next',
    text: `You're doing a training session: drills, grouped into collections. Each drill has a video and what to do, like this one.

Your task: watch the video. Which you did! Tap ✓ Mark completed to go to the next drill.`,
  },
  {
    id: TUTORIAL_CAMERA,
    title: 'Tutorial 2: record and delay',
    clip: 'camera',
    text: `Record yourself right in the app: tap Start recording. Turn on Delay to watch yourself a few seconds behind as you dance.

When you tap Stop or ✓ Mark completed, the video saves straight to your phone.`,
  },
  {
    id: TUTORIAL_RATE,
    title: 'Tutorial 3: how hard was it?',
    clip: 'rate',
    text: `At the end of a training, mark how each drill felt: Easy, Just right or Hard. That's how you know which drills to do next.

Smart training picks them for you: drills at just the right level, from how recently you did them and how hard they were.

Tap ✓ Mark completed, then mark each drill's difficulty to complete this training.`,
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
      url: `${TUTORIAL_CLIPS}${t.clip}.mp4`,
      provider: 'file',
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
