import { useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuitDrillsInLibrary, useFriends, useLibrary, useMe } from '../../data/hooks.ts'
import { StarButton } from './StarButton.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { filterLibrary, practiceOnly, tagsOf, titleOf, withAnyTag } from './filter.ts'
import { isMine } from './edit.ts'
import { recentOf, sortLibrary, suggestions, type LibSort, type Recents, type SortDir } from './assess.ts'
import { RecentBadge, SuggestedMark } from './AssessParts.tsx'
import { SearchAdd, TagsSort } from './LibraryControls.tsx'
import { useRecents } from './useRecents.ts'
import '../training/training.css'


/**
 * S19. Library: your drills and your circuits in one list, circuits marked in
 * gold, and nothing else. A circuit is a collection of your drills, so
 * its drills are always here too (useCircuitDrillsInLibrary). Search by name or
 * tag, filter by tags (any of those picked), sort six ways either way round
 * (starred first), and Add a drill, a collection or a bulk import.
 * A circuit opens its own page, with its drills in order and a Start button.
 * Editing something someone else made changes your own copy (edit.ts).
 */
export function Library() {
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const me = useMe()
  const friends = useFriends()
  const [tags, setTags] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<LibSort>('created')
  const [dir, setDir] = useState<SortDir>('desc')
  const rated = useRecents()

  const names = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  if (me.data) names.set(me.data.id, 'Yours')
  const ownerName = (id: string) => names.get(id) ?? ''

  const entries = practiceOnly(library.data ?? [])
  const shown = sortLibrary(withAnyTag(filterLibrary(entries, { kind: 'all', tag: null, q }, ownerName), tags), sort, dir, rated)
  const suggested = new Set(suggestions(entries, rated))

  return (
    <Screen name="library" title="Library">
      <SearchAdd q={q} onQ={setQ} />
      <TagsSort entries={entries} tags={tags} onTags={setTags} sort={sort} dir={dir} onSort={setSort} onDir={setDir} />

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
