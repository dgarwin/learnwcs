// The curriculum from "David's L1 Curriculum Imagination". The structure
// (weeks, focus areas, seven stages, social cues, vocabulary) is the
// teacher's. The wording has been rewritten for learners, with his go-ahead.
import type { Question, Stage, Term, Week } from './types'

export const TEACHING_STRATEGY = [
  'Give students games to teach desired behaviors through exploration.',
  'Use the same structure each week to build muscle memory and intuition.',
]

export const RULES = [
  { who: 'Leaders', rule: 'request movement on down beats.' },
  { who: 'Followers', rule: 'stay in motion until something acts on them to change.' },
]

// Daily lesson structure. The same seven stages run every week. `success`
// takes the week's body part ("your body", "your feet") so it never reads as a template.
export const STAGES: Stage[] = [
  { id: 'solo-mindfulness', name: 'Solo Mindfulness', instruction: 'Tune in and find a word for what you feel.', success: (y) => `You found a word for how ${y} felt.`, socialCue: 'All of the time' },
  { id: 'partner-mindfulness', name: 'Partner Mindfulness', instruction: 'Watch someone else and find a word for what you see.', success: () => 'You found a word for what you saw.', socialCue: 'Ask / being asked to dance' },
  { id: 'solo-movement', name: 'Solo Movement', instruction: 'Move on your own, on purpose.', success: (y) => `You moved ${y} on purpose, and you have a word for how it went.`, socialCue: 'Walking to space on floor' },
  { id: 'solo-dancing', name: 'Solo Dancing', instruction: 'Same movement, now to music.', success: (y) => `You moved ${y} to the music, and the up beat felt different from the down beat.`, socialCue: 'Arrive at space on floor' },
  { id: 'partner-movement', name: 'Partner Movement', instruction: 'Same movement, now with a partner.', success: () => 'You both moved, and it felt good to both of you.', socialCue: 'First contact' },
  { id: 'partner-dancing', name: 'Partner Dancing', instruction: 'With a partner, to music.', success: () => 'It felt good to both of you, and you could both tell the up beat from the down beat.', socialCue: 'First shared movement' },
  { id: 'west-coast-swing', name: 'West Coast Swing', instruction: 'Put it together with the two rules.', success: (y) => `You kept both rules going while ${y} did the work.`, socialCue: 'First separation' },
]

const q = (prompt: string, options: string[], why: string): Question => ({ prompt, options, answer: 0, why })

export const WEEKS: Week[] = [
  {
    n: 1,
    focus: 'Whole Body',
    vocabLine: 'Mindful · Intentional · Beat (up, down) · West Coast Swing',
    terms: [
      { term: 'Mindful', def: 'Noticing what your body is doing right now, without judging it.' },
      { term: 'Intentional', def: 'Moving on purpose. You chose the movement before it happened.' },
      { term: 'Down beat', def: 'Counts 1, 3, 5. In most songs, the low boom of the kick drum. Leaders ask here.' },
      { term: 'Up beat', def: 'Counts 2, 4, 6. In most songs, the lighter tick on top.' },
      { term: 'West Coast Swing', def: 'A partner dance done in a long, narrow lane called the slot, built on two rules.' },
    ],
    yours: 'your body',
    leaderGame: 'Take yourself and your partner for a comfortable trip along the slot, keeping to the two rules.',
    followerGame: 'Keep moving comfortably until you feel your partner change something. Then change with them.',
    movementObjective: 'Move mindfully and on purpose, with a partner, to music.',
    wcsObjective: 'Dance by the two rules.',
    socialObjective: 'Ask someone to dance, and say yes or no when you are asked.',
    feel: ['heavy', 'light', 'tall', 'wobbly', 'loose', 'stiff', 'warm', 'buzzy', 'calm', 'grounded'],
    soloMove: 'Walk around your space. Speed up, slow down, turn, stop, start again. Decide each change before you make it.',
    soloDance: 'Keep walking. Sink a little on each down beat and rise a little on each up beat.',
    social: [
      q('A song starts and you would like to dance with someone. What do you do?', ['Ask: “Would you like to dance?”', 'Take their hand and head for the floor', 'Stand nearby until they notice'], 'A clear question gives the other person a real choice.'),
      q('Someone asks you to dance and you would rather not right now.', ['Say “No, thank you.”', 'Say yes and get through it', 'Pretend you did not hear'], 'A polite no is always fine. You do not owe a reason.'),
      q('You asked. They said “No, thank you.”', ['Say “No worries!” and move on', 'Ask them why not', 'Ask again every song until it is a yes'], 'A no is about this song, not about you. Take it lightly and ask someone else.'),
    ],
  },
  {
    n: 2,
    focus: 'Torso',
    vocabLine: 'Position (left, right, center) · Collaborative (same, opposite) · LSP, RSP, SP',
    terms: [
      { term: 'Position', def: 'Where your partner is compared with you: to your left, to your right, or center, straight in front.' },
      { term: 'Collaborative', def: 'How you travel together: in the same direction, or in opposite directions.' },
      { term: 'LSP', def: 'Left side pass. The follower travels down the slot past the leader’s left side.' },
      { term: 'RSP', def: 'Right side pass. The follower travels down the slot past the leader’s right side.' },
      { term: 'SP', def: 'Sugar push. The follower comes toward the leader, then goes back to where they started.' },
    ],
    yours: 'your torso',
    leaderGame: 'Send your partner to your left, to your right, and toward you. Use your body, not your arms.',
    followerGame: 'Keep travelling down the slot and take whichever path your partner leaves open: past their left, past their right, or in and back out.',
    movementObjective: 'Move as a team with your partner.',
    wcsObjective: 'Dance a left side pass, a right side pass and a sugar push.',
    socialObjective: 'Dance a whole song without bumping into anyone.',
    feel: ['tall', 'twisted', 'open', 'closed', 'tight', 'soft', 'leaning', 'centered', 'wide', 'steady'],
    soloMove: 'Walk a straight line. Point your chest left, then right, then back to center, and let your feet follow your chest.',
    soloDance: 'Walk your line to the music. Change where your chest points only on a down beat.',
    social: [
      q('The floor is busy. How do you line up your slot?', ['In line with the couples around you', 'Diagonally, across other slots', 'Any angle, wherever there is a gap'], 'Slots that run side by side, like lanes, keep everyone out of each other’s way.'),
      q('You are leading. Another couple drifts into the far end of your slot.', ['Keep your partner close until the space clears', 'Send your partner anyway', 'Stop dancing and glare'], 'Your partner often travels backward and cannot see. You are their eyes.'),
      q('You bump into someone anyway.', ['A quick “sorry!”, check everyone is fine, carry on', 'Ignore it', 'Explain whose fault it was'], 'Bumps happen on every floor. A quick apology from both sides settles it.'),
    ],
  },
  {
    n: 3,
    focus: 'Feet',
    vocabLine: 'Footwork (walk, quad, triple)',
    terms: [
      { term: 'Footwork', def: 'How many steps you fit into the music.' },
      { term: 'Walk', def: 'Two steps in two beats. One step per beat.' },
      { term: 'Triple', def: 'Three steps in two beats. Step, quick step, step.' },
      { term: 'Quad', def: 'Four steps in two beats.' },
    ],
    yours: 'your feet',
    leaderGame: 'Change your own step speed and see if your partner’s changes with it.',
    followerGame: 'Match your partner’s step speed. Keep the speed you have until you feel theirs change.',
    movementObjective: 'Speed up and slow down on purpose.',
    wcsObjective: 'Dance your three patterns with triples.',
    socialObjective: 'Keep your eyes on your partner.',
    feel: ['heavy', 'light', 'flat', 'springy', 'quiet', 'quick', 'slow', 'rooted', 'sticky', 'sure'],
    soloMove: 'Step in place at a steady speed. Fit two steps into a slow “one, two”. Then three. Then four.',
    soloDance: 'Step to the music: walks, then triples, then quads. Make the up beat feel different from the down beat.',
    social: [
      q('Where do your eyes spend most of the dance?', ['On your partner', 'On your own feet', 'On the mirror'], 'Looking at your partner tells you where they are and tells them you are with them.'),
      q('You lose track of your feet mid-dance.', ['Look up at your partner and keep moving', 'Stare at your feet until they behave', 'Stop and start the song over'], 'Watching your feet does not fix them, and it takes you away from your partner.'),
      q('Constant eye contact feels like a lot. What is a comfortable version?', ['Look at your partner often, glance away sometimes', 'Never look at them', 'Stare without blinking'], 'Aim for attention, not a staring contest. Face and shoulders both count.'),
    ],
  },
  {
    n: 4,
    focus: 'Arms',
    vocabLine: 'Height (high, low) · RSU, LSU',
    terms: [
      { term: 'Height', def: 'Where the joined hands are: high, above the follower’s head, or low, near the waist.' },
      { term: 'RSU', def: 'Right side underarm. A right side pass with the hands high, so the follower turns under the arm.' },
      { term: 'LSU', def: 'Left side underarm. A left side pass with the hands high, so the follower turns under the arm.' },
    ],
    yours: 'your arms',
    leaderGame: 'Send your partner left, right and toward you again, this time changing your arm height.',
    followerGame: 'Keep travelling down the slot. If your joined hands go high, pass under them. If they stay low, pass beside them.',
    movementObjective: 'Use your arms on purpose while you are connected.',
    wcsObjective: 'Dance both underarm turns.',
    socialObjective: 'Stay fresh before, during and after a social dance.',
    feel: ['heavy', 'floppy', 'toned', 'stretched', 'tense', 'loose', 'long', 'springy', 'quiet', 'ready'],
    soloMove: 'Lift one hand high, above your head, then lower it to your waist. Keep your shoulders down. Swap arms.',
    soloDance: 'Walk to the music. Change your arm height only on a down beat.',
    social: [
      q('Before a social dance, you…', ['Shower, use deodorant, put on a clean shirt, brush your teeth', 'Put on extra cologne', 'Come straight from the gym'], 'You dance at arm’s length from many people. Clean and lightly scented beats strongly scented.'),
      q('Five songs in, your shirt is soaked.', ['Towel off and change into a spare shirt', 'Keep dancing, everyone sweats', 'Stand by a fan for one song'], 'Regular dancers pack a spare shirt and a small towel.'),
      q('After the social…', ['Wash your hands, and wash what you wore before next time', 'Leave the shirt in your bag for next week', 'Nothing, the dance is over'], 'You held a lot of hands tonight. Fresh kit next time is part of the same habit.'),
    ],
  },
]

/** Words for what you see in someone else, and for a movement. Shared across weeks. */
export const SEEN_WORDS = ['relaxed', 'bouncy', 'smooth', 'sharp', 'upright', 'grounded', 'hesitant', 'playful', 'still', 'busy']
export const MOVE_WORDS = ['gliding', 'bouncing', 'swaying', 'rolling', 'sinking', 'rising', 'twisting', 'reaching', 'quick', 'slow']

export const PATTERN_NAMES: Record<string, string> = {
  LSP: 'Left side pass',
  RSP: 'Right side pass',
  SP: 'Sugar push',
  RSU: 'Right side underarm',
  LSU: 'Left side underarm',
}

export const KEEP_OR_CHANGE: Question[] = [
  { prompt: 'You are walking forward. Nothing new is coming from your partner.', options: ['Keep moving', 'Change'], answer: 0, why: 'Nothing acted on you, so you keep going.' },
  { prompt: 'You are sure a turn is coming. You have not felt anything yet.', options: ['Keep moving', 'Change'], answer: 0, why: 'A guess is not a request. Wait until you feel it.' },
  { prompt: 'Your partner’s hand stops travelling and the connection stretches.', options: ['Keep moving', 'Change'], answer: 1, why: 'Something acted on you. Let it slow you down.' },
  { prompt: 'The music gets loud and exciting.', options: ['Keep moving', 'Change'], answer: 0, why: 'The music did not touch you. Your partner has not asked for anything.' },
  { prompt: 'Your partner steps out of your path.', options: ['Keep moving', 'Change'], answer: 0, why: 'An open path is an invitation to keep travelling straight through.' },
  { prompt: 'You meet your partner’s hands and feel them press toward you.', options: ['Keep moving', 'Change'], answer: 1, why: 'That press is acting on you. Slow, then go back the way you came.' },
  { prompt: 'Your partner glances to the left.', options: ['Keep moving', 'Change'], answer: 0, why: 'A look is not a lead. Keep your motion until you feel a change.' },
  { prompt: 'You feel your joined hands being drawn to one side.', options: ['Keep moving', 'Change'], answer: 1, why: 'Your partner is redirecting you. Go with it.' },
]

export const RULES_QUIZ: Question[] = [
  q('When does a leader ask for movement?', ['On a down beat', 'On an up beat', 'Whenever the leader is ready'], 'Rule 1: leaders request movement on down beats.'),
  q('You are following and already moving. Nothing changes. What do you do?', ['Keep moving', 'Stop and wait', 'Add a turn'], 'Rule 2: followers stay in motion until something acts on them to change.'),
  q('Which counts are down beats?', ['1, 3, 5', '2, 4, 6', '1, 2, 3'], 'Odd counts are down beats. Listen for the low boom.'),
]

export const FOOTWORK_QUIZ: Question[] = [
  q('Three steps in two beats is a…', ['Triple', 'Walk', 'Quad'], 'Tri-ple-step: three weight changes across two beats.'),
  q('How many steps are in a quad?', ['Four in two beats', 'Four in four beats', 'Two in two beats'], 'A quad squeezes four steps into two beats.'),
  q('One step on every beat is a…', ['Walk', 'Triple', 'Quad'], 'Walking is the slowest of the three: two steps in two beats.'),
]

export function patternQuiz(ids: string[]): Question[] {
  return ids.map((id) => {
    const options = [id, ...ids.filter((x) => x !== id)].slice(0, 3)
    const shuffled = options.map((o) => PATTERN_NAMES[o]).sort()
    return {
      prompt: 'Watch the two dancers. Which pattern is this?',
      options: shuffled,
      answer: shuffled.indexOf(PATTERN_NAMES[id]),
      why: WEEKS.flatMap((w) => w.terms).find((t) => t.term === id)!.def,
      pattern: id as Question['pattern'],
    }
  })
}

/** Recall questions for a week, plus a couple from earlier weeks to keep old words alive. */
export function vocabQuiz(week: Week): Question[] {
  const all: Term[] = WEEKS.flatMap((w) => w.terms)
  const earlier = WEEKS.filter((w) => w.n < week.n).flatMap((w) => w.terms)
  const picks = [...shuffle(week.terms).slice(0, 3), ...shuffle(earlier).slice(0, 2)]
  return picks.map((t) => {
    const wrong = shuffle(all.filter((x) => x.term !== t.term)).slice(0, 2)
    const options = shuffle([t, ...wrong]).map((x) => x.term)
    return { prompt: t.def, options, answer: options.indexOf(t.term), why: `${t.term}: ${t.def}` }
  })
}

export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
