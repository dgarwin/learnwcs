// Dance moves for the dancer in their studio: a few pixel frames each, on the
// same 20×28 grid as the sprite. Pure data, so the studio, the onboarding
// preview and tests all draw the same thing.
import type { DanceMove } from '@8bit/shared'
import type { Rect, SpriteArt } from './sprite.ts'

export interface MoveFrame extends SpriteArt {
  /** Vertical offset in grid pixels (a bounce). */
  dy?: number
}

export interface MoveDef {
  label: string
  /** Milliseconds per frame. */
  ms: number
  frames: MoveFrame[]
}

export const DANCE_MOVES: readonly DanceMove[] = ['floss', 'twerk', 'ghost-lead', 'ghost-follow', 'carlton']

// ---- front-facing pieces ----
const HEAD: Rect[] = [
  [7, 1, 6, 6, 'skin'], [9, 7, 2, 1, 'skin'],
  [6, 0, 8, 2, 'hair'], [6, 2, 1, 3, 'hair'], [13, 2, 1, 3, 'hair'],
  [7, 8, 6, 7, 'top'],
]
const HIPS = (dx = 0): Rect[] => [[7 + dx, 15, 6, 2, 'bottom']]
const LEGS = (dx = 0): Rect[] => [
  [7 + dx, 17, 2, 8, 'bottom'], [6 + dx, 25, 3, 2, 'shoes'],
  [11 + dx, 17, 2, 8, 'bottom'], [11 + dx, 25, 3, 2, 'shoes'],
]
const ARMS_DOWN: Rect[] = [[5, 8, 2, 4, 'top'], [5, 12, 2, 4, 'skin'], [13, 8, 2, 4, 'top'], [13, 12, 2, 4, 'skin']]

/** Floss: both arms swing to one side while the hips go the other. */
const FLOSS_SIDE: Rect[] = [
  ...HEAD, ...HIPS(1), ...LEGS(1),
  // the near arm out and down to the left, the far arm across the body, its hand showing on the left
  [4, 10, 3, 2, 'top'], [2, 11, 2, 3, 'skin'],
  [7, 12, 6, 2, 'top'], [5, 13, 2, 2, 'skin'],
]
const FLOSS_MID: Rect[] = [...HEAD, ...HIPS(), ...LEGS(), ...ARMS_DOWN]

/** Carlton: arms swing together across the body, a foot steps out. */
const CARLTON_SWING: Rect[] = [
  ...HEAD, ...HIPS(),
  [7, 11, 6, 2, 'top'], [13, 12, 2, 2, 'skin'],
  [13, 9, 3, 2, 'top'], [16, 10, 2, 3, 'skin'],
  [7, 17, 2, 4, 'bottom'], [5, 21, 2, 4, 'bottom'], [4, 25, 3, 2, 'shoes'],
  [11, 17, 2, 8, 'bottom'], [11, 25, 3, 2, 'shoes'],
]

// ---- side-facing twerk: squat, hands on knees, the hips pop ----
const TWERK = (popped: boolean): Rect[] => [
  [9, 4, 5, 6, 'skin'], [14, 7, 1, 1, 'skin'],
  [8, 3, 6, 2, 'hair'], [8, 5, 1, 4, 'hair'],
  [9, 10, 4, 5, 'top'],
  popped ? [4, 12, 7, 4, 'bottom'] : [5, 13, 7, 4, 'bottom'],
  [12, 11, 2, 5, 'top'], [12, 16, 2, 2, 'skin'],
  [6, 17, 2, 8, 'bottom'], [5, 25, 3, 2, 'shoes'],
  [11, 17, 2, 8, 'bottom'], [11, 25, 4, 2, 'shoes'],
]
const TWERK_EYES: [number, number, number, number][] = [[12, 6, 1, 2]]

const side = { facing: 'side' } as const

export const MOVES: Record<DanceMove, MoveDef> = {
  floss: {
    label: 'Floss',
    ms: 160,
    frames: [{ rects: FLOSS_SIDE }, { rects: FLOSS_MID }, { rects: FLOSS_SIDE, flip: true }, { rects: FLOSS_MID }],
  },
  twerk: {
    label: 'Twerk',
    ms: 170,
    frames: [{ ...side, rects: TWERK(false), eyes: TWERK_EYES }, { ...side, rects: TWERK(true), eyes: TWERK_EYES, dy: -1 }],
  },
  // Ghost WCS: dancing with a partner who isn't there. The lead holds the
  // connection forward and walks the triples; the follow faces back and styles.
  'ghost-lead': {
    label: 'Ghost WCS (lead)',
    ms: 190,
    frames: [
      { ...side, arms: 'forward', legs: 'step' },
      { ...side, arms: 'forward', legs: 'together', dy: -1 },
      { ...side, arms: 'forward', legs: 'step' },
      { ...side, arms: 'forward', legs: 'together', dy: -1 },
      { ...side, arms: 'down', legs: 'step' },
      { ...side, arms: 'forward', legs: 'together' },
    ],
  },
  'ghost-follow': {
    label: 'Ghost WCS (follow)',
    ms: 190,
    frames: [
      { ...side, flip: true, arms: 'forward', legs: 'step' },
      { ...side, flip: true, arms: 'forward', legs: 'together', dy: -1 },
      { ...side, flip: true, arms: 'forward', legs: 'step' },
      { facing: 'front', pose: 'dance' },
      { facing: 'front', pose: 'dance', flip: true, dy: -1 },
      { ...side, flip: true, arms: 'forward', legs: 'together' },
    ],
  },
  carlton: {
    label: 'The Carlton',
    ms: 200,
    frames: [
      { rects: CARLTON_SWING },
      { rects: CARLTON_SWING, flip: true },
      { rects: CARLTON_SWING },
      { rects: CARLTON_SWING, flip: true },
      { facing: 'front', pose: 'dance' },
    ],
  },
}

/**
 * The one frame that stands for each move in a still picture (every share
 * picture and its preview): the move's most recognisable moment.
 */
export const STILL_FRAME: Record<DanceMove, number> = {
  floss: 0,
  twerk: 1, // hips popped
  'ghost-lead': 0,
  'ghost-follow': 0,
  carlton: 0,
}

/** Frame `i` of a move (wraps), or the plain dance pose when there's no move. */
export function moveFrame(move: DanceMove | undefined, i: number): MoveFrame {
  if (!move) return { pose: 'dance' }
  const f = MOVES[move].frames
  return f[((i % f.length) + f.length) % f.length]
}
