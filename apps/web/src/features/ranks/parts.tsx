// Pieces shared by the Leaderboards (S22), History (S23) and Share board (S24) screens.
import type { BoardRow } from '@8bit/shared'
import { Link } from 'react-router'
import { Sprite } from '../../pixel/Sprite.tsx'
import { plural, podiumOrder, studioLink } from './progress.ts'

const HEIGHTS = { 1: 80, 2: 56, 3: 44 } as Record<number, number>

/** The top three on blocks: 2nd, 1st, 3rd. You are marked gold. */
export function Podium({ rows, meId, size = 46, scale = 1, linked = false }: { rows: BoardRow[]; meId?: string; size?: number; scale?: number; linked?: boolean }) {
  if (rows.length === 0) return null
  return (
    <ol className="rk-podium" data-testid="podium" aria-label="Top three">
      {podiumOrder(rows.slice(0, 3)).map(({ row, place }) => {
        const me = row.uid === meId
        const cls = place === 1 ? 'rk-block rk-first' : me ? 'rk-block rk-me' : 'rk-block'
        const step = (
          <>
            <Sprite look={row.sprite} height={size} pose={place === 1 ? 'dance' : 'stand'} />
            <div className={cls} style={{ height: Math.round(HEIGHTS[place] * scale) }}>
              <b>{me ? 'You' : row.displayName}</b>
              <span>{plural(row.days28, 'day')}</span>
              <span className="sr-only">, place {place}</span>
            </div>
          </>
        )
        return (
          <li key={row.uid} className="rk-step">
            {linked ? (
              <Link {...studioLink(row)} className="rk-step-link" data-testid={`podium-${row.uid}`}>
                {step}
              </Link>
            ) : step}
          </li>
        )
      })}
    </ol>
  )
}

