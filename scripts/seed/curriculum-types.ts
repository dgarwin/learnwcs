export type Role = 'leader' | 'follower'
export type PatternId = 'LSP' | 'RSP' | 'SP' | 'RSU' | 'LSU'

export interface Term {
  term: string
  def: string
  /** Set when the term is a pattern rather than a word. */
  pattern?: PatternId
  /** Where the word first comes up: [stage, step]. It is defined there. */
  at: [number, number]
  /** The game moment (0-6) where it is defined, when that differs from its stage. */
  game?: number
}

export interface Question {
  prompt: string
  options: string[]
  answer: number
  why: string
  /** Looping top-down animation shown above the prompt. */
  pattern?: PatternId
}

export type Step =
  | { kind: 'info'; title: string; body: string[]; beats?: boolean; terms?: Term[] }
  | { kind: 'word'; title: string; prompt: string; chips: string[]; hint: string; terms?: Term[] }
  | { kind: 'move'; title: string; instruction: string; success: string; seconds: number; music: boolean; check: string; solo?: string; beats?: boolean; terms?: Term[] }
  | { kind: 'social'; week: number; role: 'leader' | 'follower'; moments: { name: string; line: string }[] }
  | { kind: 'quiz'; title: string; intro?: string; questions: Question[] }

export interface Stage {
  id: string
  name: string
  instruction: string
  success: (yours: string) => string
}

export interface Week {
  n: number
  /** Which game this part plays: 1 is the fundamentals (Parts 1 and 2 share it), 2 patterns, 3 footwork, 4 arms. */
  as: number
  /** Parts 1 and 2 split one game: the solo half, then the partner half. */
  half?: 'solo' | 'partner'
  /** What you will be able to do. **Words** in double asterisks are shown in bold. */
  objectives: string[]
  /** Rules shown under the objectives, with their heading. */
  rules?: { title: string; items: string[] }
  /** The week's name, e.g. "Using Your Arms". */
  title: string
  /** One line on what the week gets you. */
  tagline: string
  /** What this week's dance game is about. */
  game: string
  focus: string
  /** The focus area as the learner would say it: "your feet". */
  yours: string
  /** The week's words, for the week page. Patterns are listed separately. */
  vocabLine: string
  terms: Term[]
  leaderGame: string
  followerGame: string
  movementObjective: string
  wcsObjective: string
  socialObjective: string
  feel: string[]
  soloMove: string
  soloDance: string
  social: Question[]
  /** One line per moment of a social dance (see MOMENTS), using this week's material. */
  dance: string[]
}
