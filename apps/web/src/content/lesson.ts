// Builds the steps for one stage of one week. The seven stages are assembled
// the same way every week (teaching strategy 2); only the focus area, the
// vocabulary and the partner game change.
import { FOOTWORK_QUIZ, MOMENTS, MOVE_WORDS, HOW_WCS_WORKS, RULES_QUIZ, SEEN_WORDS, STAGES, patternQuiz, shuffle, vocabQuiz } from './curriculum'
import type { Role, Step, Week } from './types'

const NO_PARTNER = 'No partner nearby? Picture one at the far end of your slot and move as if they were there.'

function gameLine(week: Week, role: Role) {
  return role === 'leader' ? week.leaderGame : week.followerGame
}

/** Each word is defined on the step where it first comes up. */
export function buildStage(week: Week, stageIndex: number, role: Role): Step[] {
  const steps = stageSteps(week, stageIndex, role)
  return steps.map((step, i) => {
    const terms = week.terms.filter((t) => t.at[0] === stageIndex && t.at[1] === i)
    return terms.length && (step.kind === 'info' || step.kind === 'word' || step.kind === 'move') ? { ...step, terms } : step
  })
}

function stageSteps(week: Week, stageIndex: number, role: Role): Step[] {
  if (stageIndex >= STAGES.length) return [{ kind: 'social', week: week.n, role, moments: MOMENTS.map((name, i) => ({ name, line: week.dance[i] })) }]
  const stage = STAGES[stageIndex]
  const focus = week.focus.toLowerCase()
  switch (stageIndex) {
    case 0:
      return [
        { kind: 'info', title: `Part ${week.n}: ${week.title}`, body: [week.tagline], beats: week.as === 1 },
        { kind: 'word', title: stage.name, prompt: `Stand still and put your attention on your ${focus}. What is it like right now?`, chips: week.feel, hint: 'Name the sensation. There is no right answer.' },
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
        { kind: 'move', title: stage.name, instruction: week.soloDance, success: stage.success(week.yours), seconds: 50, music: true, check: 'Did the up beat feel different from the down beat?', beats: week.as === 1 },
      ]
    case 4:
      return [
        { kind: 'move', title: stage.name, instruction: gameLine(week, role), success: stage.success(week.yours), seconds: 60, music: false, check: 'Was it comfortable for both of you?', solo: NO_PARTNER },
      ]
    case 5:
      return [
        { kind: 'move', title: stage.name, instruction: gameLine(week, role), success: stage.success(week.yours), seconds: 75, music: true, check: 'Comfortable for both, with a clear up beat and down beat?', solo: NO_PARTNER },
      ]
    default: {
      const check: Step =
        week.as === 1
          ? { kind: 'quiz', title: 'Leading and following', questions: RULES_QUIZ }
          : week.as === 3
            ? { kind: 'quiz', title: 'Walk, triple, quad', questions: FOOTWORK_QUIZ }
            : { kind: 'quiz', title: 'Name that pattern', questions: shuffle(patternQuiz(week.as === 2 ? ['LSP', 'RSP', 'SP'] : ['RSU', 'LSU', 'LSP', 'RSP'])) }
      return [
        { kind: 'info', title: 'West Coast Swing', body: [...HOW_WCS_WORKS, `This week: ${week.wcsObjective.replace(/^./, (c) => c.toLowerCase())}`] },
        check,
        { kind: 'quiz', title: 'Words so far', intro: 'Which word matches the meaning?', questions: vocabQuiz(week) },
        { kind: 'move', title: stage.name, instruction: `Dance West Coast Swing. Leaders initiate movement on down beats. Followers keep moving until something changes their movement. ${week.wcsObjective}`, success: stage.success(week.yours), seconds: 90, music: true, check: 'Did leading and following feel clear?', solo: NO_PARTNER },
      ]
    }
  }
}
