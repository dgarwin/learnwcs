import type { DanceMove, SpriteLook } from '@8bit/shared'
import { Sprite } from './Sprite.tsx'
import { useMoveFrame } from './useMove.ts'

/** A dancer doing their move (or the plain dance pose without one). */
export function MovingSprite({ look, move, size = 3, 'aria-label': label }: { look?: Partial<SpriteLook>; move?: DanceMove; size?: number; 'aria-label'?: string }) {
  const { dy = 0, ...frame } = useMoveFrame(move)
  return <Sprite look={look} {...frame} size={size} aria-label={label} style={{ transform: `translateY(${dy * size}px)` }} data-move={move ?? ''} />
}
