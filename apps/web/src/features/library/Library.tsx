import { useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuitDrillsInLibrary, useFriends, useLibrary, useMe, useStarInLibrary } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { filterLibrary, KIND_LABEL, kindCounts, KINDS, practiceOnly, tagsOf, titleOf, type KindFilter } from './filter.ts'
import { isMine } from './edit.ts'
import { ANY, filterByAssessment, recentOf, sortEntries, suggestions, type AssessQuery, type Recents, type SortBy } from './assess.ts'
import { AssessFilters, RecentBadge, SuggestedMark } from './AssessParts.tsx'
import { TagChips } from './TagChips.tsx'
import { useRecents } from './useRecents.ts'
import '../training/training.css'


/**
 * S19. Library: your drills and your circuits in one list, circuits marked in
 * gold, and nothing else. A circuit is a collection of your drills, so
 * its drills are always here too (useCircuitDrillsInLibrary). Search by name or
 * tag, filter by kind or tag or by how a drill felt and when you last did it,
 * sort, add a drill or a circuit, and edit any of them.
 * A circuit opens its own page, with its drills in order and a Start button.
 * Editing something someone else made changes your own copy (edit.ts).
 */
export function Library() {
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const me = useMe()
  const friends = useFriends()
  const [kind, setKind] = useState<KindFilter>('all')
  const [tag, setTag] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortBy>('saved')
  const [feel, setFeel] = useState<AssessQuery>(ANY)
  const rated = useRecents()

  const names = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  if (me.data) names.set(me.data.id, 'Yours')
  const ownerName = (id: string) => names.get(id) ?? ''

  const entries = practiceOnly(library.data ?? [])
  const counts = kindCounts(entries)
  const shown = sortEntries(filterByAssessment(filterLibrary(entries, { kind, tag, q }, ownerName), feel, rated), sort, rated)
  const suggested = new Set(suggestions(entries, rated))

  return (
    <Screen name="library" title="Library">
      <div className="row lib-adds">
        <Link to="/library/add?for=train" className="btn grow" data-testid="library-add-drill">+ Drill</Link>
        <Link to="/circuits/new" className="btn grow" data-testid="library-add-circuit">+ Collection</Link>
        <Link to="/library/import" className="btn grow" data-testid="library-import">Import</Link>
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
      <TagChips entries={entries} tag={tag} onTag={setTag} testid="library-tags" />

      <AssessFilters sort={sort} onSort={setSort} query={feel} onQuery={setFeel} />

      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label="Drills and collections">
        {shown.map((l) => (
          <Row key={l.id} entry={l} owner={ownerName(l.item?.owner.id ?? l.circuit?.owner.id ?? '')} mine={isMine(l, me.data?.id)} rated={rated} suggested={suggested.has(l.id)} />
        ))}
      </ul>
      {library.data && shown.length === 0 && (
        <p className="muted" data-testid="library-empty">
          {entries.length === 0 ? 'Nothing here yet. Add a drill, then put drills together into a collection.' : 'Nothing matches. Try another word or tag.'}
        </p>
      )}
    </Screen>
  )
}

/** Star it to list it first, here and on Practice. */
function StarButton({ id, title, on }: { id: string; title: string; on: boolean }) {
  const star = useStarInLibrary()
  return (
    <button
      type="button"
      className={on ? 'btn lib-star is-on' : 'btn lib-star'}
      aria-pressed={on}
      aria-label={`Star ${title}`}
      onClick={() => star.mutate({ id, starred: !on })}
      data-testid={`star-${id}`}
    >
      <Icon name="star" size={24} color={on ? '#ffc94a' : '#6b6b78'} />
    </button>
  )
}

function Row({ entry, owner, mine, rated, suggested }: { entry: LibraryEntry; owner: string; mine: boolean; rated: Recents; suggested: boolean }) {
  const title = titleOf(entry)
  const tags = tagsOf(entry)
  const c = entry.circuit
  const badge = c ? 'Collection' : 'Drill'
  const what = c
    ? `${c.steps.length} ${c.steps.length === 1 ? 'drill' : 'drills'}`
    : ''
  const meta = [what, mine ? 'Yours' : owner, ...tags.slice(0, 3).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  const href = c ? `/circuits/${encodeURIComponent(c.id)}` : entry.item ? `/c/${encodeURIComponent(entry.item.id)}` : null

  return (
    <li className={c ? 'lib-row lib-row-circuit' : 'lib-row lib-row-item'} data-testid={`lib-${entry.id}`} data-kind={c ? 'circuit' : 'item'}>
      <div className="row" style={{ gap: 8 }}>
        {href ? (
          <Link to={href} className="lib-main">
            <span className={c ? 'lib-kind lib-kind-circuit' : 'lib-kind'} aria-hidden="true">{badge}</span>
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <b className="lib-title">{title}</b>
              {meta && <span className="muted lib-meta">{meta}</span>}
              <span className="row badge-row">
                {suggested && <SuggestedMark testid={`suggested-${entry.id}`} />}
                <RecentBadge r={recentOf(entry, rated)} testid={`feel-${entry.id}`} />
              </span>
            </span>
          </Link>
        ) : (
          <span className="lib-main muted">{title}</span>
        )}
        <StarButton id={entry.id} title={title} on={!!entry.starred} />
      </div>
    </li>
  )
}
