// Builds the steps for one stage of one week. The seven stages are assembled
// the same way every week (teaching strategy 2); only the focus area, the
// vocabulary and the game change.
import { FOOTWORK_QUIZ, KEEP_OR_CHANGE, MOVE_WORDS, RULES_QUIZ, SEEN_WORDS, STAGES, patternQuiz, shuffle, vocabQuiz } from './curriculum'
import type { Role, Step, Week } from './types'

const NO_PARTNER = 'No partner nearby? Play the on-screen version, then picture a partner at the far end of your slot.'

/** The on-screen game for a week and role. `music` is off for Partner Movement and on from Partner Dancing. */
export function gameFor(week: Week, role: 'leader' | 'follower', music: boolean): Step {
  if (role === 'leader') {
    if (week.n === 1) return { kind: 'park' }
    if (week.n === 3) return { kind: 'footwork', mode: 'free' }
    return { kind: 'pattern', mode: 'lead', heights: week.n === 4, music }
  }
  if (week.n === 1) return { kind: 'quiz', title: 'Keep moving, or change?', intro: 'You are the follower. For each moment, decide: did something act on you?', questions: shuffle(KEEP_OR_CHANGE).slice(0, 6) }
  if (week.n === 3) return { kind: 'footwork', mode: 'echo' }
  return { kind: 'pattern', mode: 'read', heights: week.n === 4, music: false }
}

function roleGames(week: Week, role: Role, music: boolean): Step[] {
  const roles: ('leader' | 'follower')[] = role === 'both' ? ['leader', 'follower'] : [role]
  return roles.map((r) => gameFor(week, r, music))
}

function gameLine(week: Week, role: Role) {
  if (role === 'leader') return `Leader game: ${week.leaderGame}`
  if (role === 'follower') return `Follower game: ${week.followerGame}`
  return `Leader game: ${week.leaderGame} Follower game: ${week.followerGame}`
}

export function buildStage(week: Week, stageIndex: number, role: Role): Step[] {
  const stage = STAGES[stageIndex]
  const focus = week.focus.toLowerCase()
  switch (stageIndex) {
    case 0:
      return [
        { kind: 'info', title: `Week ${week.n}: ${week.focus}`, body: [week.movementObjective, week.wcsObjective], rules: week.n === 1, terms: week.terms },
        { kind: 'word', title: stage.name, prompt: `Stand still for three slow breaths. Put your attention on your ${focus}. What is it like right now?`, chips: week.feel, hint: 'Name the sensation. There is no right answer.' },
      ]
    case 1:
      return [
        { kind: 'word', title: stage.name, prompt: `Watch a partner, someone across the room, or a dancer in a video. What do you notice about their ${focus}?`, chips: SEEN_WORDS, hint: 'Describe what you see, not what they should fix.' },
        { kind: 'quiz', title: 'On the social floor', intro: week.socialObjective, questions: week.social },
      ]
    case 2:
      return [
        { kind: 'move', title: stage.name, instruction: week.soloMove, success: stage.success(week.yours), seconds: 40, music: false, check: 'Did you move on purpose?' },
        { kind: 'word', title: 'Name the movement', prompt: `One word for how your ${focus} moved just now.`, chips: MOVE_WORDS, hint: 'Any word that fits.' },
      ]
    case 3:
      return [
        week.n === 3 ? { kind: 'footwork', mode: 'echo' } : { kind: 'beattap' },
        { kind: 'move', title: stage.name, instruction: week.soloDance, success: stage.success(week.yours), seconds: 50, music: true, check: 'Did the up beat feel different from the down beat?' },
      ]
    case 4:
      return [
        ...roleGames(week, role, false),
        { kind: 'move', title: stage.name, instruction: gameLine(week, role), success: stage.success(week.yours), seconds: 60, music: false, check: 'Was it comfortable for both of you?', solo: NO_PARTNER },
      ]
    case 5:
      return [
        ...roleGames(week, role, true),
        { kind: 'move', title: stage.name, instruction: gameLine(week, role), success: stage.success(week.yours), seconds: 75, music: true, check: 'Comfortable for both, with a clear up beat and down beat?', solo: NO_PARTNER },
      ]
    default: {
      const check: Step =
        week.n === 1
          ? { kind: 'quiz', title: 'The two rules', questions: RULES_QUIZ }
          : week.n === 3
            ? { kind: 'quiz', title: 'Walk, triple, quad', questions: FOOTWORK_QUIZ }
            : { kind: 'quiz', title: 'Name that pattern', questions: shuffle(patternQuiz(week.n === 2 ? ['LSP', 'RSP', 'SP'] : ['RSU', 'LSU', 'LSP', 'RSP'])) }
      return [
        check,
        { kind: 'quiz', title: 'Words so far', intro: 'Which word matches the meaning?', questions: vocabQuiz(week) },
        { kind: 'move', title: stage.name, instruction: `Dance with both rules switched on. Leaders ask on down beats. Followers stay in motion until something changes them. ${week.wcsObjective}`, success: stage.success(week.yours), seconds: 90, music: true, check: 'Did you keep to both rules?', solo: NO_PARTNER },
      ]
    }
  }
}
