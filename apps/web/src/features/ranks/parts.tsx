// Pieces shared by the Ranks (S22), Me (S23) and Share board (S24) screens.
import { Link } from 'react-router'
import type { BoardRow } from '@8bit/shared'
import { Sprite } from '../../pixel/Sprite.tsx'
import { plural, podiumOrder, sceneLabel, type BoardTab } from './progress.ts'

const href = (tab: BoardTab) => (tab === 'friends' ? '/ranks' : `/ranks?board=${tab}`)

/** Friends, the home scene, Global and Me, as in the mockups' segmented control. */
export function RanksTabs({ active, scene }: { active: BoardTab | 'me'; scene?: string }) {
  const tabs: { key: BoardTab | 'me'; label: string; to: string }[] = [
    { key: 'friends', label: 'Friends', to: href('friends') },
    { key: 'scene', label: sceneLabel(scene), to: href('scene') },
    { key: 'global', label: 'Global', to: href('global') },
    { key: 'me', label: 'Me', to: '/ranks/me' },
  ]
  return (
    <nav className="rk-tabs" aria-label="Boards">
      {tabs.map((t) => (
        <Link key={t.key} to={t.to} replace className="rk-tab" aria-current={t.key === active ? 'page' : undefined} data-testid={`rk-tab-${t.key}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}

const HEIGHTS = { 1: 80, 2: 56, 3: 44 } as Record<number, number>

/** The top three on blocks: 2nd, 1st, 3rd. You are marked gold. */
export function Podium({ rows, meId, size = 46, scale = 1 }: { rows: BoardRow[]; meId?: string; size?: number; scale?: number }) {
  if (rows.length === 0) return null
  return (
    <ol className="rk-podium" data-testid="podium" aria-label="Top three">
      {podiumOrder(rows.slice(0, 3)).map(({ row, place }) => {
        const me = row.uid === meId
        const cls = place === 1 ? 'rk-block rk-first' : me ? 'rk-block rk-me' : 'rk-block'
        return (
          <li key={row.uid} className="rk-step">
            <Sprite look={row.sprite} height={size} pose={place === 1 ? 'dance' : 'stand'} />
            <div className={cls} style={{ height: Math.round(HEIGHTS[place] * scale) }}>
              <b>{me ? 'You' : row.displayName}</b>
              <span>{plural(row.days28, 'day')}</span>
              <span className="sr-only">, {plural(row.minutes28, 'minute')}, place {place}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

