import { PIXEL_ICONS, type IconArt, type IconName } from './iconArt.ts'

export type { IconName } from './iconArt.ts'

/**
 * A pixel icon. `size` is the CSS size of the longer side; pick a multiple of
 * the icon's grid (16, 24, 32…) for perfectly even pixels.
 */
export function Icon({ name, size = 24, color = 'currentColor', label }: { name: IconName; size?: number; color?: string; label?: string }) {
  const art: IconArt = PIXEL_ICONS[name]
  const [gw, gh] = art.grid
  const k = size / Math.max(gw, gh)
  return (
    <svg
      className="pixel"
      width={Math.round(gw * k)}
      height={Math.round(gh * k)}
      viewBox={`0 0 ${gw} ${gh}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={name}
    >
      {art.layers.map((l, i) => (
        <path key={i} d={l.d} fill={l.fill ?? color} fillRule={l.evenOdd ? 'evenodd' : undefined} />
      ))}
    </svg>
  )
}
