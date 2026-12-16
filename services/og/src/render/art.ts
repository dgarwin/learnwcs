// The pixel art, from the same pure modules the app draws with
// (apps/web/src/pixel), as SVG images for satori.
import type { Room, SpriteLook } from '@8bit/shared'
import { spriteBox, spriteSvgString } from '../../../../apps/web/src/pixel/sprite.ts'
import { OWNER_SPOT, STUDIO_H, STUDIO_W, studioSvgString } from '../../../../apps/web/src/pixel/studio.ts'
import type { Slots } from '../store.ts'
import { h, img, svgUri, type Child, type El, type Style } from './h.ts'
import { qrMatrix, qrSvg } from './qr.ts'

export function sprite(look: SpriteLook, scale: number, style: Style = {}, pose: 'dance' | 'stand' = 'dance'): El {
  const { width, height } = spriteBox(scale)
  return img(svgUri(spriteSvgString({ look, pose, scale })), width, height, style)
}

/** The studio at an integer scale, with its owner dancing on the boards and anything else laid over it. */
export function studio(room: Room, slots: Slots, look: SpriteLook, scale: number, style: Style = {}, ...over: Child[]): El {
  const s = Math.max(1, Math.round(scale))
  return h(
    'div',
    { position: 'relative', width: STUDIO_W * s, height: STUDIO_H * s, ...style },
    img(svgUri(studioSvgString({ room, slots, scale: s })), STUDIO_W * s, STUDIO_H * s, { position: 'absolute', left: 0, top: 0 }),
    sprite(look, OWNER_SPOT.scale * s, { position: 'absolute', left: OWNER_SPOT.x * s, top: OWNER_SPOT.y * s }),
    ...over,
  )
}

/**
 * A QR code exactly `target` px square, whatever the link's length: the code
 * is drawn at a whole number of pixels per module and centred on a cream tile
 * of the full size, so every card's code is the same size.
 */
export function qr(text: string, target: number, style: Style = {}): El {
  const n = qrMatrix(text).size + 8
  const px = Math.max(1, Math.floor(target / n)) * n
  return h('div', { width: target, height: target, flexShrink: 0, alignItems: 'center', justifyContent: 'center', background: '#f5f0e6', ...style },
    img(svgUri(qrSvg(text, px)), px, px),
  )
}
