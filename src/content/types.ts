export type Role = 'leader' | 'follower' | 'both'
export type PatternId = 'LSP' | 'RSP' | 'SP' | 'RSU' | 'LSU' | 'BLOCK'
export type Unit = 'walk' | 'triple' | 'quad'

export interface Term {
  term: string
  def: string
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
  | { kind: 'info'; title: string; body: string[]; rules?: boolean; terms?: Term[] }
  | { kind: 'word'; title: string; prompt: string; chips: string[]; hint: string }
  | { kind: 'move'; title: string; instruction: string; success: string; seconds: number; music: boolean; check: string; solo?: string }
  | { kind: 'quiz'; title: string; intro?: string; questions: Question[] }
  | { kind: 'beattap' }
  | { kind: 'park' }
  | { kind: 'pattern'; mode: 'lead' | 'read'; heights: boolean; music: boolean }
  | { kind: 'footwork'; mode: 'echo' | 'free' }

export interface Stage {
  id: string
  name: string
  instruction: string
  success: (yours: string) => string
  socialCue: string
}

export interface Week {
  n: number
  focus: string
  /** The focus area as the learner would say it: "your feet". */
  yours: string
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
}
