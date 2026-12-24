import { useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useFriends, useLibrary, useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { roughMinutes } from '../training/plan.ts'
import { allTags, filterLibrary, KIND_LABEL, kindCounts, KINDS, tagsOf, titleOf, type KindFilter } from './filter.ts'
import { editHref, isMine } from './edit.ts'
import '../training/training.css'

const TYPE_LABEL = { drill: 'Drill', video: 'Video', song: 'Song', playlist: 'Playlist', note: 'Note' } as const
const MAX_TAG_CHIPS = 8

/**
 * S19. Library: your drills (and the videos, songs and notes you saved) and
 * your circuits in one list, circuits marked in gold. Search by name or tag,
 * filter by kind or tag, add a drill or a circuit, and edit any of them.
 * Editing something someone else made changes your own copy (edit.ts).
 */
export function Library() {
  const library = useLibrary()
  const me = useMe()
  const friends = useFriends()
  const [kind, setKind] = useState<KindFilter>('all')
  const [tag, setTag] = useState<string | null>(null)
  const [q, setQ] = useState('')

  const names = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  if (me.data) names.set(me.data.id, 'Yours')
  const ownerName = (id: string) => names.get(id) ?? ''

  const entries = library.data ?? []
  const counts = kindCounts(entries)
  const tags = allTags(entries).slice(0, MAX_TAG_CHIPS)
  const shown = filterLibrary(entries, { kind, tag, q }, ownerName)

  return (
    <Screen name="library" title="Library" back="/train">
      <div className="row lib-adds">
        <Link to="/library/add?for=train" className="btn grow" data-testid="library-add-drill">+ Add drill</Link>
        <Link to="/circuits/new" className="btn grow" data-testid="library-add-circuit">+ Add circuit</Link>
      </div>
      <label className="sr-only" htmlFor="library-q">Search by name or tag</label>
      <input
        id="library-q"
        className="input"
        type="search"
        placeholder="Search by name or #tag"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        data-testid="library-search"
      />
      <div className="chip-row" role="group" aria-label="Show">
        {KINDS.filter((k) => k === 'all' || counts[k] > 0).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'all' ? `All ${counts.all}` : KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {tags.length > 0 && (
        <div className="chip-row" role="group" aria-label="Tags">
          {tags.map((t) => (
            <button key={t} type="button" className="lib-tag" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              #{t}
            </button>
          ))}
        </div>
      )}

      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label="Drills and circuits">
        {shown.map((l) => (
          <Row key={l.id} entry={l} owner={ownerName(l.item?.owner.id ?? l.circuit?.owner.id ?? '')} mine={isMine(l, me.data?.id)} />
        ))}
      </ul>
      {library.data && shown.length === 0 && (
        <p className="muted" data-testid="library-empty">
          {entries.length === 0 ? 'Nothing here yet. Add a drill, or save one from a studio.' : 'Nothing matches. Try another word or tag.'}
        </p>
      )}
    </Screen>
  )
}

function Row({ entry, owner, mine }: { entry: LibraryEntry; owner: string; mine: boolean }) {
  const title = titleOf(entry)
  const tags = tagsOf(entry)
  const c = entry.circuit
  const badge = c ? 'Circuit' : entry.item ? TYPE_LABEL[entry.item.type] : 'Gone'
  const what = c ? `${c.steps.length} ${c.steps.length === 1 ? 'step' : 'steps'} · ${roughMinutes(c.totalSec)}` : ''
  const meta = [what, mine ? 'Yours' : owner, ...tags.slice(0, 3).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  const href = c ? `/train/play?circuit=${encodeURIComponent(c.id)}` : entry.item ? `/c/${encodeURIComponent(entry.item.id)}` : null
  const edit = editHref(entry)

  return (
    <li className={c ? 'lib-row lib-row-circuit' : 'lib-row lib-row-item'} data-testid={`lib-${entry.id}`} data-kind={c ? 'circuit' : 'item'}>
      <div className="row" style={{ gap: 8 }}>
        {href ? (
          <Link to={href} className="lib-main">
            <span className={c ? 'lib-kind lib-kind-circuit' : 'lib-kind'} aria-hidden="true">{badge}</span>
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <b className="lib-title">{title}</b>
              {meta && <span className="muted lib-meta">{meta}</span>}
            </span>
          </Link>
        ) : (
          <span className="lib-main muted">{title}</span>
        )}
        {edit && (
          <Link to={edit} className="btn lib-edit-btn" aria-label={`Edit ${title}`} data-testid={`edit-${entry.id}`}>
            Edit
          </Link>
        )}
      </div>
    </li>
  )
}
