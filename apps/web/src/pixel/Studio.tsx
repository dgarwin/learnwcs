import type { Room } from '@8bit/shared'
import type { CSSProperties } from 'react'
import './pixel.css'
import type { DanceMove } from '@8bit/shared'
import { spritePaths, type SpriteArt } from './sprite.ts'
import { useMoveFrame } from './useMove.ts'
import {
  OWNER_SPOT,
  ROOM_COLORS,
  roomShapes,
  shelfShapes,
  STUDIO_H,
  STUDIO_W,
  type RoomColors,
  type ShelfAward,
  type StudioShape,
} from './studio.ts'

export interface StudioProps {
  room?: Room
  /** Override the room's wall, floor and accent. */
  colors?: Partial<RoomColors>
  /** What stands on the shelf, in order: a book per public collection, a drill per public drill. */
  shelf?: readonly ShelfAward[]
  /** The owner's look: they stand in the room. Shorthand for `owner={{ look }}`. */
  look?: SpriteArt['look']
  /** The owner sprite with a pose. Defaults to dancing, facing front. */
  owner?: SpriteArt
  /** The owner's dance move, played over and over (with `look`). */
  move?: DanceMove
  /** Integer scale (each studio unit is `scale` CSS px). Omit to fill the width, as in the mockup. */
  scale?: number
  /** Accessible name of the whole studio, e.g. "Maya’s studio". */
  'aria-label'?: string
  className?: string
  style?: CSSProperties
  'data-testid'?: string
}

function Shape({ s }: { s: StudioShape }) {
  if (s.rect) {
    const [x, y, width, height] = s.rect
    return <rect x={x} y={y} width={width} height={height} fill={s.fill} fillOpacity={s.opacity} />
  }
  return <path d={s.d} fill={s.fill} fillOpacity={s.opacity} />
}

/**
 * A studio room (canvas component "Studio"): the room, the shelf of awards
 * on the back wall and the owner dancing. A picture only: what's on the
 * shelf is listed, and opened, below the room.
 */
export function Studio({ room = 'den', colors, shelf = [], look, owner, move, scale, className, style, 'aria-label': label, 'data-testid': testid }: StudioProps) {
  const c = { ...ROOM_COLORS[room], ...colors }
  const s = scale === undefined ? undefined : Math.max(1, Math.round(scale))
  const { dy = 0, ...frame } = useMoveFrame(owner ? undefined : move)
  const who: SpriteArt | undefined = owner ?? (look ? { look, ...frame } : undefined)
  return (
    <div
      className={className ? `pixel-studio ${className}` : 'pixel-studio'}
      style={{ width: s ? STUDIO_W * s : '100%', ...style }}
      role={label ? 'group' : undefined}
      aria-label={label}
      data-room={room}
      data-testid={testid}
    >
      <svg
        className="pixel"
        viewBox={`0 0 ${STUDIO_W} ${STUDIO_H}`}
        width={s ? STUDIO_W * s : '100%'}
        height={s ? STUDIO_H * s : undefined}
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={{ display: 'block' }}
      >
        {roomShapes(c).map((sh, i) => <Shape key={i} s={sh} />)}
        <g data-shelf={shelf.join(' ')}>
          {shelfShapes(shelf, c).map((sh, i) => <Shape key={i} s={sh} />)}
        </g>
        {who && (
          <g transform={`translate(${OWNER_SPOT.x + OWNER_SPOT.scale} ${OWNER_SPOT.y + OWNER_SPOT.scale + dy * OWNER_SPOT.scale}) scale(${OWNER_SPOT.scale})`} data-owner="" data-move={move ?? ''}>
            {spritePaths(who).map((p, i) => <path key={i} d={p.d} fill={p.fill} fillOpacity={p.opacity} />)}
          </g>
        )}
      </svg>
    </div>
  )
}
