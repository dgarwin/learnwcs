import type { SpriteLook } from '@8bit/shared'
import { Sprite } from '../pixel/Sprite.tsx'

/** @deprecated Use `Sprite` from `src/pixel`. Kept so in-flight code still builds: `size` is a target height in px. */
export function SpriteBox({ look, size = 44, label }: { look?: SpriteLook; size?: number; label?: string }) {
  return <Sprite look={look} height={size} aria-label={label} />
}
