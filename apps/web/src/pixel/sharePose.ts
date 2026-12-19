import type { DanceMove, SpriteLook } from '@8bit/shared'
import { MOVES, STILL_FRAME } from './moves.ts'
import type { SpriteArt } from './sprite.ts'

/**
 * How your dancer stands in every shared picture (dance card, studio, your
 * board, the og images): a still of your own move, the same frame everywhere.
 * Previews of a share hold it too, so what you see is what gets sent. With no
 * move, the plain dance pose.
 */
export function SHARE_POSE(look: SpriteLook, move?: DanceMove): SpriteArt {
  if (!move) return { look, pose: 'dance' }
  const { dy: _dy, ...frame } = MOVES[move].frames[STILL_FRAME[move]]
  return { ...frame, look }
}
