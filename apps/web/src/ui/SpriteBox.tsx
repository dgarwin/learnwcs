import type { SpriteLook } from '@8bit/shared'

// A stand-in for the pixel Sprite (WS-PIXEL owns the real one): a head and a
// body in the person's colours, on the same 20×28 proportions.
export function SpriteBox({ look, size = 44, label }: { look?: SpriteLook; size?: number; label?: string }) {
  const w = Math.round((size * 20) / 28)
  const skin = look?.skin ?? '#c98b62'
  const hair = look?.hair ?? '#4a2a17'
  const top = look?.top ?? '#3b3b45'
  const bottom = look?.bottom ?? '#26324f'
  return (
    <svg
      className="pixel pixelated"
      width={w}
      height={size}
      viewBox="0 0 20 28"
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-sprite-placeholder=""
    >
      <rect x="5" y="1" width="10" height="3" fill={hair} />
      <rect x="5" y="4" width="10" height="7" fill={skin} />
      <rect x="4" y="11" width="12" height="8" fill={top} />
      <rect x="5" y="19" width="10" height="7" fill={bottom} />
      <rect x="5" y="26" width="4" height="2" fill={look?.shoes ?? '#f5f0e6'} />
      <rect x="11" y="26" width="4" height="2" fill={look?.shoes ?? '#f5f0e6'} />
    </svg>
  )
}
