// A row of the library list: what it is, its name, whose it is, its tags,
// how it went lately; the star (or another action) on the right. Your library
// and someone else's studio both list things this way.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { recentOf, type Recents } from './assess.ts'
import { RecentBadge, SuggestedMark } from './AssessParts.tsx'
import { tagsOf, titleOf } from './filter.ts'
import { useLongPress } from './longPress.ts'
import { StarButton } from './StarButton.tsx'

export function LibraryRow({ entry, owner, mine, rated, suggested, picking = false, picked = false, onPick, action, badge: extra }: {
  entry: LibraryEntry; owner: string; mine: boolean; rated: Recents; suggested: boolean
  /** Picking rows (your library): a tap picks this one (or unpicks it) instead of opening it. */
  picking?: boolean; picked?: boolean; onPick?: () => void
  /** In place of the star: someone else's studio has Save here. */
  action?: ReactNode
  /** Something more with the row's badges (Discover: the Top drill mark). */
  badge?: ReactNode
}) {
  const hold = useLongPress(() => { if (onPick && (!picking || !picked)) onPick() })
  const title = titleOf(entry)
  const tags = tagsOf(entry)
  const c = entry.circuit
  const list = entry.item?.type === 'playlist'
  const badge = c ? 'Coll.' : list ? 'Music' : 'Drill'
  const what = c
    ? `${c.steps.length} ${c.steps.length === 1 ? 'drill' : 'drills'}`
    : ''
  const meta = [what, mine ? 'Yours' : owner, ...tags.slice(0, 3).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  const href = c ? `/circuits/${encodeURIComponent(c.id)}` : entry.item ? `/c/${encodeURIComponent(entry.item.id)}` : null

  return (
    <li className={`${c ? 'lib-row lib-row-circuit' : list ? 'lib-row lib-row-playlist' : 'lib-row lib-row-item'}${picked ? ' is-picked' : ''}`} data-testid={`lib-${entry.id}`} data-kind={c ? 'circuit' : 'item'} {...(onPick ? hold : {})}>
      <div className="row" style={{ gap: 8 }}>
        {picking ? (
          <button type="button" role="checkbox" aria-checked={picked} className="lib-main lib-pick" onClick={onPick} data-testid={`pick-${entry.id}`}>
            <span className={picked ? 'lib-check is-on' : 'lib-check'} aria-hidden="true">{picked ? '✓' : ''}</span>
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <b className="lib-title">{title}</b>
              {meta && <span className="muted lib-meta">{meta}</span>}
            </span>
          </button>
        ) : href ? (
          <Link to={href} className="lib-main">
            <span className={c ? 'lib-kind lib-kind-circuit' : list ? 'lib-kind lib-kind-playlist' : 'lib-kind'} aria-hidden="true">{badge}</span>
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <b className="lib-title">{title}</b>
              {meta && <span className="muted lib-meta">{meta}</span>}
              {!list && <span className="row badge-row">
                {suggested && <SuggestedMark testid={`suggested-${entry.id}`} />}
                {extra}
                <RecentBadge r={recentOf(entry, rated)} testid={`feel-${entry.id}`} />
              </span>}
            </span>
          </Link>
        ) : (
          <span className="lib-main muted">{title}</span>
        )}
        {!picking && (action ?? <StarButton id={entry.id} title={title} on={!!entry.starred} />)}
      </div>
    </li>
  )
}
