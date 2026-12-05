// The curriculum from "David's L1 Curriculum Imagination". The structure
// (weeks, focus areas, seven stages, social cues, vocabulary) is the
// teacher's. The wording has been rewritten for learners, with his go-ahead.
import type { Question, Stage, Term, Week } from './types'

export const TEACHING_STRATEGY = [
  'Give students games to teach desired behaviors through exploration.',
  'Use the same structure each week to build muscle memory and intuition.',
]

// How leading and following work. Introduced at the start of the West Coast
// Swing stage each week, as ordinary lesson content.
export const HOW_WCS_WORKS = [
  'In West Coast Swing, leaders initiate movement on down beats.',
  'Followers stay in motion until something acts on them to change.',
]

// A social dance, start to finish. Each week ends by walking through these
// seven moments with that week's material. They line up one-to-one with the
// seven stages (waiting at the edge = solo mindfulness ... stretching away = West Coast Swing).
/** The game plays the stages solo first: Solo Mindfulness, Solo Movement, Solo Dancing, then the partnered four. */
export const GAME_ORDER = [0, 2, 3, 1, 4, 5, 6]

export const MOMENTS = [
  'You’re at the edge of the floor, waiting for a dance',
  'You ask someone to dance, or someone asks you',
  'You walk out onto the floor together',
  'You find a spot with room to dance',
  'You take each other’s hands',
  'You start moving together',
  'You stretch away for the first time',
]

export const FINALE: Stage = { id: 'social-dance', name: 'Social dance run-through', instruction: 'One whole dance, start to finish.', success: () => '' }

// Daily lesson structure. The same seven stages run every week. `success`
// takes the week's body part ("your body", "your feet") so it never reads as a template.
export const STAGES: Stage[] = [
  { id: 'solo-mindfulness', name: 'Solo Mindfulness', instruction: 'Tune in and find a word for what you feel.', success: (y) => `You found a word for how ${y} felt.` },
  { id: 'partner-mindfulness', name: 'Partner Mindfulness', instruction: 'Watch someone else and find a word for what you see.', success: () => 'You found a word for what you saw.' },
  { id: 'solo-movement', name: 'Solo Movement', instruction: 'Move on your own, on purpose.', success: (y) => `You moved ${y} on purpose, and you have a word for how it went.` },
  { id: 'solo-dancing', name: 'Solo Dancing', instruction: 'Same movement, now to music.', success: (y) => `You moved ${y} to the music, and the up beat felt different from the down beat.` },
  { id: 'partner-movement', name: 'Partner Movement', instruction: 'Same movement, now with a partner.', success: () => 'You both moved, and it felt good to both of you.' },
  { id: 'partner-dancing', name: 'Partner Dancing', instruction: 'With a partner, to music.', success: () => 'It felt good to both of you, and you could both tell the up beat from the down beat.' },
  { id: 'west-coast-swing', name: 'West Coast Swing', instruction: 'Put it all together as West Coast Swing.', success: (y) => `You danced West Coast Swing, and ${y} did the work.` },
]

const q = (prompt: string, options: string[], why: string): Question => ({ prompt, options, answer: 0, why })

export const WEEKS: Week[] = [
  {
    n: 1,
    title: 'Partner Dance Fundamentals',
    game: 'Start on the left of the floor. Ask Sam to dance and take your first steps together.',
    tagline: 'Go from zero to dancing West Coast Swing in one day!',
    focus: 'Whole Body',
    vocabLine: 'Mindful · Intentional · Beat (up, down) · West Coast Swing',
    terms: [
      { term: 'Mindful', at: [0, 1], def: 'Noticing what your body is doing right now, without judging it.' },
      { term: 'Intentional', at: [2, 0], def: 'Moving on purpose. You chose the movement before it happened.' },
      { term: 'Down beat', at: [0, 0], game: 3, def: 'Counts 1, 3, 5. In most songs, the low boom of the kick drum. Leaders initiate movement here.' },
      { term: 'Up beat', at: [0, 0], game: 3, def: 'Counts 2, 4, 6. In most songs, the lighter tick on top.' },
      { term: 'West Coast Swing', at: [6, 0], def: 'A partner dance done in a long, narrow lane called the slot.' },
    ],
    yours: 'your body',
    leaderGame: 'Take yourself and your partner for a comfortable trip along the slot, initiating movement on down beats.',
    followerGame: 'Keep moving comfortably until you feel your partner change something. Then change with them.',
    movementObjective: 'Move mindfully and on purpose, with a partner, to music.',
    wcsObjective: 'Dance West Coast Swing with a partner.',
    socialObjective: 'Ask someone to dance, and say yes or no when you are asked.',
    feel: ['heavy', 'light', 'tall', 'wobbly', 'loose', 'stiff', 'warm', 'buzzy', 'calm', 'grounded'],
    soloMove: 'Walk around your space. Speed up, slow down, turn, stop, start again. Decide each change before you make it.',
    soloDance: 'Keep walking. Sink a little on each down beat and rise a little on each up beat.',
    social: [
      q('A song starts and you would like to dance with someone. What do you do?', ['Ask: “Would you like to dance?”', 'Take their hand and head for the floor', 'Stand nearby until they notice'], 'A clear question gives the other person a real choice.'),
      q('Someone asks you to dance and you would rather not right now.', ['Say “No, thank you.”', 'Say yes and get through it', 'Pretend you did not hear'], 'A polite no is always fine. You do not owe a reason.'),
      q('You asked. They said “No, thank you.”', ['Say “No worries!” and move on', 'Ask them why not', 'Ask again every song until it is a yes'], 'A no is about this song, not about you. Take it lightly and ask someone else.'),
    ],
    dance: [
      'The room is all yours for now. Stand still and notice your body.',
      'Pick someone and ask: “Would you like to dance?”',
      'Walk out together. Make sure to be mindful of your partner and intentional with your speed.',
      'Stop. Listen for boom, tick. Let your body sink on the boom and rise on the tick.',
      'Take hands. Check it is comfortable for both of you before anything else happens.',
      'Start moving together, gently. Leaders initiate movement on a boom. Followers, once you are moving, keep moving.',
      'Let the space between you grow, then settle. That is your first taste of West Coast Swing.',
    ],
  },
  {
    n: 2,
    title: 'Our First Patterns',
    game: 'Start at the top of the floor. Sam asks you back! Dance a Left Side Pass, a Right Side Pass and a Sugar Push.',
    tagline: 'Turn intentional movement into common West Coast Swing patterns!',
    focus: 'Torso',
    vocabLine: 'Position (left, right, center) · Collaborative (same, opposite)',
    terms: [
      { term: 'Position', at: [4, 0], def: 'Where your partner is compared with you: to your left, to your right, or center, straight in front.' },
      { term: 'Collaborative', at: [4, 0], def: 'How you travel together: in the same direction, or in opposite directions.' },
      { term: 'Left Side Pass', at: [6, 0], game: 5, pattern: 'LSP', def: 'The follower travels down the slot past the leader’s left side.' },
      { term: 'Right Side Pass', at: [6, 0], game: 5, pattern: 'RSP', def: 'The follower travels down the slot past the leader’s right side.' },
      { term: 'Sugar Push', at: [6, 0], game: 5, pattern: 'SP', def: 'The follower comes toward the leader, then goes back to where they started.' },
    ],
    yours: 'your torso',
    leaderGame: 'Send your partner to your left, to your right, and toward you. Use your body, not your arms.',
    followerGame: 'Keep travelling down the slot and take whichever path your partner leaves open: past their left, past their right, or in and back out.',
    movementObjective: 'Move as a team with your partner.',
    wcsObjective: 'Dance a Left Side Pass, a Right Side Pass and a Sugar Push.',
    socialObjective: 'Dance a whole song without bumping into anyone.',
    feel: ['tall', 'twisted', 'open', 'closed', 'tight', 'soft', 'leaning', 'centered', 'wide', 'steady'],
    soloMove: 'Walk a straight line. Point your chest left, then right, then back to center, and let your feet follow your chest.',
    soloDance: 'Walk your line to the music. Change where your chest points only on a down beat.',
    social: [
      q('The floor is busy. How do you line up your slot?', ['In line with the couples around you', 'Diagonally, across other slots', 'Any angle, wherever there is a gap'], 'Slots that run side by side, like lanes, keep everyone out of each other’s way.'),
      q('You are leading. Another couple drifts into the far end of your slot.', ['Keep your partner close until the space clears', 'Send your partner anyway', 'Stop dancing and glare'], 'Your partner often travels backward and cannot see. You are their eyes.'),
      q('You bump into someone anyway.', ['A quick “sorry!”, check everyone is fine, carry on', 'Ignore it', 'Explain whose fault it was'], 'Bumps happen on every floor. A quick apology from both sides settles it.'),
    ],
    dance: [
      'The room is all yours for now. Notice your torso. Tall? Twisted?',
      'Someone you danced with last week comes over to ask you. A clear yes and a kind “No, thank you” are both good answers. As you answer, notice how they are standing.',
      'Walk out together, mindful of where you and your partner are going as you move through the floor.',
      'Look around before you settle. Line your slot up with the couples next to you so nobody’s paths cross.',
      'Take hands and face each other, chest to chest.',
      'Leaders, step off the slot or stay in it. Followers, keep travelling and take the open path.',
      'Finish a Left Side Pass, a Right Side Pass or a Sugar Push stretched apart. Leaders, check the slot behind your partner is still clear.',
    ],
  },
  {
    n: 3,
    title: 'West Coast Swing Footwork',
    game: 'Start on the right of the floor. Ask Jo to dance and play with walks, triples and quads.',
    tagline: 'Refine your patterns by changing your step speed!',
    focus: 'Feet',
    vocabLine: 'Footwork (walk, quad, triple)',
    terms: [
      { term: 'Footwork', at: [2, 0], game: 3, def: 'How many steps you fit into the music.' },
      { term: 'Walk', at: [2, 0], game: 3, def: 'Two steps in two beats. One step per beat.' },
      { term: 'Triple', at: [2, 0], game: 3, def: 'Three steps in two beats. Step, quick step, step.' },
      { term: 'Quad', at: [2, 0], game: 3, def: 'Four steps in two beats.' },
    ],
    yours: 'your feet',
    leaderGame: 'Change your own step speed and see if your partner’s changes with it.',
    followerGame: 'Match your partner’s step speed. Keep the speed you have until you feel theirs change.',
    movementObjective: 'Speed up and slow down on purpose.',
    wcsObjective: 'Lead and follow triples inside your three patterns.',
    socialObjective: 'Keep your eyes on your partner.',
    feel: ['heavy', 'light', 'flat', 'springy', 'quiet', 'quick', 'slow', 'rooted', 'sticky', 'sure'],
    soloMove: 'Step in place at a steady speed. Fit two steps into a slow “one, two”. Then three. Then four.',
    soloDance: 'Step to the music: walks, then triples, then quads. Make the up beat feel different from the down beat.',
    social: [
      q('Where do your eyes spend most of the dance?', ['On your partner', 'On your own feet', 'On the mirror'], 'Looking at your partner tells you where they are and tells them you are with them.'),
      q('You lose track of your feet mid-dance.', ['Look up at your partner and keep moving', 'Stare at your feet until they behave', 'Stop and start the song over'], 'Watching your feet does not fix them, and it takes you away from your partner.'),
      q('Constant eye contact feels like a lot. What is a comfortable version?', ['Look at your partner often, glance away sometimes', 'Never look at them', 'Stare without blinking'], 'Aim for attention, not a staring contest. Face and shoulders both count.'),
    ],
    dance: [
      'The room is all yours for now. Feel your feet on the floor. Heavy? Springy?',
      'Ask someone new to dance, and look at the person, not the floor.',
      'Walk out and feel every step land.',
      'Find the boom and the tick, then step in place: walk, walk.',
      'Take hands. Eyes up, on your partner.',
      'Start with walks. Leaders, change your step speed when you choose to: a triple, a quad, back to walks. Followers, keep the speed you have until you feel it change. Keep looking at each other.',
      'As you stretch away, keep your feet in step with each other. Leaders set the speed, followers match it. Still looking at your partner?',
    ],
  },
  {
    n: 4,
    title: 'Arm Day',
    game: 'Start at the bottom of the floor. Jo asks you back! Lift the hands for underarm turns.',
    tagline: 'Add more patterns and variations by moving your arms!',
    focus: 'Arms',
    vocabLine: 'Height (high, low)',
    terms: [
      { term: 'Height', at: [2, 0], game: 4, def: 'Where the joined hands are: high, above the follower’s head, or low, near the waist.' },
      { term: 'Right Side Under', at: [6, 0], game: 5, pattern: 'RSU', def: 'A Right Side Pass with the hands high, so the follower turns under the arm.' },
      { term: 'Left Side Under', at: [6, 0], game: 5, pattern: 'LSU', def: 'A Left Side Pass with the hands high, so the follower turns under the arm.' },
    ],
    yours: 'your arms',
    leaderGame: 'Send your partner left, right and toward you again, this time changing your arm height.',
    followerGame: 'Keep travelling down the slot. If your joined hands go high, pass under them. If they stay low, pass beside them.',
    movementObjective: 'Use your arms on purpose while you are connected.',
    wcsObjective: 'Dance a Right Side Under and a Left Side Under.',
    socialObjective: 'Stay fresh before, during and after a social dance.',
    feel: ['heavy', 'floppy', 'toned', 'stretched', 'tense', 'loose', 'long', 'springy', 'quiet', 'ready'],
    soloMove: 'Lift one hand high, above your head, then lower it to your waist. Keep your shoulders down. Swap arms.',
    soloDance: 'Walk to the music. Change your arm height only on a down beat.',
    social: [
      q('Before a social dance, you…', ['Shower, use deodorant, put on a clean shirt, brush your teeth', 'Put on extra cologne', 'Come straight from the gym'], 'You dance at arm’s length from many people. Clean and lightly scented beats strongly scented.'),
      q('Five songs in, your shirt is soaked.', ['Towel off and change into a spare shirt', 'Keep dancing, everyone sweats', 'Stand by a fan for one song'], 'Regular dancers pack a spare shirt and a small towel.'),
      q('After the social…', ['Wash your hands, and wash what you wore before next time', 'Leave the shirt in your bag for next week', 'Nothing, the dance is over'], 'You held a lot of hands tonight. Fresh kit next time is part of the same habit.'),
    ],
    dance: [
      'The room is all yours for now. Notice your arms. Heavy? Loose?',
      'Your partner from last week comes over to ask you. Say yes and offer a hand with a relaxed arm.',
      'Walk out with your arms easy by your sides.',
      'Find the boom and the tick. Let your arms stay quiet while your body catches the beat.',
      'Take hands low, near the waist. Toned, not tense.',
      'Leaders, step off the slot on a boom, then raise the joined hands or keep them low. Followers, high means pass under, low means pass beside.',
      'Come out of the turn and lower the hands as you settle apart. Thank your partner, and towel off before the next dance.',
    ],
  },
]

/** Words for what you see in someone else, and for a movement. Shared across weeks. */
export const SEEN_WORDS = ['relaxed', 'bouncy', 'smooth', 'sharp', 'upright', 'grounded', 'hesitant', 'playful', 'still', 'busy']
export const MOVE_WORDS = ['gliding', 'bouncing', 'swaying', 'rolling', 'sinking', 'rising', 'twisting', 'reaching', 'quick', 'slow']

export const PATTERN_NAMES: Record<string, string> = {
  LSP: 'Left Side Pass',
  RSP: 'Right Side Pass',
  SP: 'Sugar Push',
  RSU: 'Right Side Under',
  LSU: 'Left Side Under',
}

export const RULES_QUIZ: Question[] = [
  q('When does a leader initiate movement?', ['On a down beat', 'On an up beat', 'Whenever the leader is ready'], 'Leaders initiate movement on down beats.'),
  q('You are following and already moving. Nothing changes. What do you do?', ['Keep moving', 'Stop and wait', 'Add a turn'], 'Followers stay in motion until something acts on them to change.'),
  q('Which counts are down beats?', ['1, 3, 5', '2, 4, 6', '1, 2, 3'], 'Odd counts are down beats. Listen for the low boom.'),
]

export const FOOTWORK_QUIZ: Question[] = [
  q('Three steps in two beats is a…', ['Triple', 'Walk', 'Quad'], 'Tri-ple-step: three weight changes across two beats.'),
  q('How many steps are in a quad?', ['Four in two beats', 'Four in four beats', 'Two in two beats'], 'A quad squeezes four steps into two beats.'),
  q('One step on every beat is a…', ['Walk', 'Triple', 'Quad'], 'Walking is the slowest of the three: two steps in two beats.'),
  q('You are following. The pattern usually has a triple here, but your partner is still walking. What do you do?', ['Keep walking', 'Triple anyway', 'Stop and wait'], 'A triple is led, like everything else. No change from your partner means no change from you.'),
]

export function patternQuiz(ids: string[]): Question[] {
  return ids.map((id) => {
    const options = [id, ...ids.filter((x) => x !== id)].slice(0, 3)
    const shuffled = options.map((o) => PATTERN_NAMES[o]).sort()
    return {
      prompt: 'Watch the two dancers. Which pattern is this?',
      options: shuffled,
      answer: shuffled.indexOf(PATTERN_NAMES[id]),
      why: WEEKS.flatMap((w) => w.terms).find((t) => t.pattern === id)!.def,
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
