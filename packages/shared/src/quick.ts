// Quick practice is one special drill per dancer, items/quick_<uid>: made the
// first time you finish one, never in your library, Smart practice or Discover,
// but in your History, its stats and its own drill page like any other drill.
// Each practice keeps the key tags you chose (SessionDoc.tags); the drill's
// own tags are every key tag you've ever chosen for it.
export const QUICK_TITLE = 'Quick practice'
const PREFIX = 'quick_'

/** Your Quick practice drill's id. */
export const quickDrillId = (uid: string): string => `${PREFIX}${uid}`
/** Whether a drill is someone's Quick practice. */
export const isQuickDrill = (id: string): boolean => id.startsWith(PREFIX)
