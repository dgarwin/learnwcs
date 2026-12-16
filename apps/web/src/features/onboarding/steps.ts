// The first-time setup steps (J3, canvas S2–S8), in order, under /start/<id>.
// The first five carry the "n of 5" progress bar. Every step but the
// character and sign-in can be skipped.
export const START_STEPS = [
  { id: 'dancer', title: 'Make your dancer', skippable: false },
  { id: 'learn', title: 'Want to learn West Coast Swing?', skippable: true },
  { id: 'catchphrase', title: 'Your catchphrase', skippable: true },
  { id: 'studio', title: 'Your studio', skippable: true },
  { id: 'save', title: 'Save your dancer', skippable: false },
  { id: 'visit', title: 'Everything in a studio is something its owner shared', skippable: true },
  { id: 'card', title: 'Your dance card is ready', skippable: true },
] as const

export type StartStepId = (typeof START_STEPS)[number]['id']

/** Steps with the progress bar ("1 of 5" … "5 of 5"). */
export const PROGRESS_STEPS = 5

export const CATCHPHRASE_PRESETS = ['One more song!', 'Anchor’s away!', 'Who’s DJing tonight?', 'I’m just here for the blues', 'Sugar push, sugar push!']

/** Where the first visit goes when nobody brought you in. */
export const STARTER_HANDLE = 'coach_wren'

/** No step offers more than this many options in one choice (J3). */
export const MAX_CHOICES = 6

export const stepIndex = (id: string) => START_STEPS.findIndex((s) => s.id === id)
