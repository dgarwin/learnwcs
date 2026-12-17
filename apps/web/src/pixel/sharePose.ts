import type { SpriteLook } from '@8bit/shared'
import type { SpriteArt } from './sprite.ts'

/**
 * The one pose every shared picture uses (dance card, studio, your board, the
 * og images): dancing, facing front. Previews of a share hold it too, so what
 * you see is what gets sent.
 */
export const SHARE_POSE = (look: SpriteLook): SpriteArt => ({ look, pose: 'dance' })
