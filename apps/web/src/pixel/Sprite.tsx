import type { CSSProperties } from 'react'
import { scaleForHeight, spriteBox, spritePaths, SPRITE_VIEW, type SpriteArt } from './sprite.ts'

export interface SpriteProps extends SpriteArt {
  /** Integer pixel scale: each grid pixel is `size` CSS px. Default 3. */
  size?: number
  /** Or a target height in CSS px, snapped to the nearest multiple of the 28-pixel grid. Wins over `size`. */
  height?: number
  /** Accessible name. Without one the sprite is decorative (hidden from screen readers). */
  'aria-label'?: string
  className?: string
  style?: CSSProperties
  'data-testid'?: string
}

/**
 * The dancer (canvas component "Sprite"): inline SVG, crisp edges, always at an
 * integer scale so every grid pixel lands on whole device pixels.
 */
export function Sprite({ size = 3, height, className, style, 'aria-label': label, 'data-testid': testid, ...art }: SpriteProps) {
  const scale = height === undefined ? Math.max(1, Math.round(size)) : scaleForHeight(height)
  const box = spriteBox(scale)
  const { x, y, w, h } = SPRITE_VIEW
  return (
    <svg
      className={className ? `pixel ${className}` : 'pixel'}
      style={{ display: 'block', flexShrink: 0, ...style }}
      width={box.width}
      height={box.height}
      viewBox={`${x} ${y} ${w} ${h}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-sprite=""
      data-testid={testid}
    >
      {spritePaths(art).map((p, i) => (
        <path key={i} d={p.d} fill={p.fill} fillOpacity={p.opacity} />
      ))}
    </svg>
  )
}
