import { ICONS, type IconName } from './iconPaths.ts'

export function Icon({ name, size = 24, color = 'currentColor' }: { name: IconName; size?: number; color?: string }) {
  return (
    <svg className="pixel" width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path d={ICONS[name]} fill={color} />
    </svg>
  )
}
