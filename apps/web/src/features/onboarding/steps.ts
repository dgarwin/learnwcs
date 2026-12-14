// The first-time setup steps (J3, canvas S2–S8), in order, under /start/<id>.
export const START_STEPS = [
  { id: 'dancer', title: 'Make your dancer' },
  { id: 'catchphrase', title: 'Your catchphrase' },
  { id: 'studio', title: 'Your studio' },
  { id: 'save', title: 'Save your dancer' },
  { id: 'visit', title: 'Everything in a studio is something its owner shared' },
  { id: 'card', title: 'Your dance card is ready' },
] as const

export type StartStepId = (typeof START_STEPS)[number]['id']

export const CATCHPHRASE_PRESETS = ['Five, six, let’s get it!', 'Anchor like you mean it', 'One more song?', 'Ask me to dance!']

/** Where the first visit goes when nobody brought you in. */
export const STARTER_HANDLE = 'coach_rio'
