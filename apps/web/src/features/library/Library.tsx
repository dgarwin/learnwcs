import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useArchive, useCircuitDrillsInLibrary, useDeleteCircuit, useDeleteItem, useFriends, useLibrary, useMe, useRemoveFromLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { allTags, archivedOnly, filterLibrary, KIND_LABEL, kindCounts, KINDS, practiceOnly, tagsOf, titleOf, type KindFilter } from './filter.ts'
import { editHref, isMine } from './edit.ts'
import { ANY, filterByAssessment, recentOf, sortEntries, suggestions, type AssessQuery, type Recents, type SortBy } from './assess.ts'
import { AssessFilters, RecentBadge, SuggestedMark } from './AssessParts.tsx'
import { useRecents } from './useRecents.ts'
import '../training/training.css'

const MAX_TAG_CHIPS = 8

/**
 * S19. Library: your drills and your circuits in one list, circuits marked in
 * gold, and nothing else. A circuit is a collection of your drills, so
 * its drills are always here too (useCircuitDrillsInLibrary). Search by name or
 * tag, filter by kind or tag or by how a drill felt and when you last did it,
 * sort, add a drill or a circuit, and edit any of them.
 * A circuit opens its own page, with its drills in order and a Start button.
 * Editing something someone else made changes your own copy (edit.ts).
 * Archived ones are kept but left out, under their own chip, with Restore
 * and Delete.
 */
export function Library() {
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const me = useMe()
  const friends = useFriends()
  const [kind, setKind] = useState<KindFilter>('all')
  // The archived view is in the address, so coming back from a drill keeps it.
  const [params, setParams] = useSearchParams()
  const archived = params.get('show') === 'archived'
  const setArchived = (on: boolean) => setParams(on ? { show: 'archived' } : {}, { replace: true })
  const [tag, setTag] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortBy>('saved')
  const [feel, setFeel] = useState<AssessQuery>(ANY)
  const rated = useRecents()

  const names = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  if (me.data) names.set(me.data.id, 'Yours')
  const ownerName = (id: string) => names.get(id) ?? ''

  const active = practiceOnly(library.data ?? [])
  const stored = archivedOnly(library.data ?? [])
  const showArchived = archived && stored.length > 0
  const entries = showArchived ? stored : active
  const counts = kindCounts(active)
  const tags = allTags(entries).slice(0, MAX_TAG_CHIPS)
  const found = filterLibrary(entries, { kind: showArchived ? 'all' : kind, tag, q }, ownerName)
  const shown = showArchived ? found : sortEntries(filterByAssessment(found, feel, rated), sort, rated)
  const suggested = new Set(suggestions(entries, rated))
  // Which of your collections use each drill: such a drill stays in your library.
  const usedIn = new Map<string, string>()
  for (const l of library.data ?? []) for (const st of l.circuit?.steps ?? []) if (!usedIn.has(st.itemId)) usedIn.set(st.itemId, l.circuit!.name)

  return (
    <Screen name="library" title="Library" back="/train">
      <div className="row lib-adds">
        <Link to="/library/add?for=train" className="btn grow" data-testid="library-add-drill">+ Add drill</Link>
        <Link to="/circuits/new" className="btn grow" data-testid="library-add-circuit">+ Add collection</Link>
      </div>
      <Link to="/library/import" className="lib-import" data-testid="library-import">Import drills from a sheet ›</Link>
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
          <button key={k} type="button" className="chip" aria-pressed={!showArchived && kind === k} onClick={() => { setKind(k); setArchived(false) }}>
            {k === 'all' ? `All ${counts.all}` : KIND_LABEL[k]}
          </button>
        ))}
        {stored.length > 0 && (
          <button type="button" className="chip" aria-pressed={showArchived} onClick={() => setArchived(true)} data-testid="library-archived">
            Archived {stored.length}
          </button>
        )}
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

      {showArchived
        ? <p className="muted lib-archived-note" data-testid="library-archived-note">Kept, but out of your library and practice. Restore to bring one back.</p>
        : <AssessFilters sort={sort} onSort={setSort} query={feel} onQuery={setFeel} />}

      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label="Drills and collections">
        {shown.map((l) => (
          <Row key={l.id} entry={l} owner={ownerName(l.item?.owner.id ?? l.circuit?.owner.id ?? '')} mine={isMine(l, me.data?.id)} rated={rated} suggested={!showArchived && suggested.has(l.id)} usedIn={usedIn.get(l.id)} />
        ))}
      </ul>
      {library.data && shown.length === 0 && (
        <p className="muted" data-testid="library-empty">
          {active.length === 0 && !showArchived ? 'Nothing here yet. Add a drill, then put drills together into a collection.' : 'Nothing matches. Try another word or tag.'}
        </p>
      )}
    </Screen>
  )
}

function Row({ entry, owner, mine, rated, suggested, usedIn }: { entry: LibraryEntry; owner: string; mine: boolean; rated: Recents; suggested: boolean; usedIn?: string }) {
  const title = titleOf(entry)
  const tags = tagsOf(entry)
  const c = entry.circuit
  const badge = c ? 'Collection' : 'Drill'
  const what = c
    ? `${c.steps.length} ${c.steps.length === 1 ? 'drill' : 'drills'}`
    : ''
  const meta = [what, mine ? 'Yours' : owner, ...tags.slice(0, 3).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  const href = c ? `/circuits/${encodeURIComponent(c.id)}` : entry.item ? `/c/${encodeURIComponent(entry.item.id)}` : null
  const edit = entry.archivedAt ? null : editHref(entry)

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
        {edit && (
          <Link to={edit} className="btn lib-edit-btn" aria-label={`Edit ${title}`} data-testid={`edit-${entry.id}`}>
            Edit
          </Link>
        )}
      </div>
      {entry.archivedAt && <ArchivedActions entry={entry} title={title} mine={mine} usedIn={usedIn} />}
    </li>
  )
}

/**
 * An archived row's two ways out: Restore brings it back into the library and
 * practice; Delete, after a second tap, deletes it for good. One you made is
 * deleted; one someone else made just leaves your library (theirs stays),
 * unless one of your collections uses it: then it stays, and we say why.
 */
function ArchivedActions({ entry, title, mine, usedIn }: { entry: LibraryEntry; title: string; mine: boolean; usedIn?: string }) {
  const archive = useArchive()
  const delItem = useDeleteItem()
  const delCircuit = useDeleteCircuit()
  const unsave = useRemoveFromLibrary()
  const [confirm, setConfirm] = useState(false)
  const busy = archive.isPending || delItem.isPending || delCircuit.isPending || unsave.isPending
  const failed = delItem.isError || delCircuit.isError || unsave.isError || archive.isError
  const remove = () => {
    if (!mine) unsave.mutate(entry.id)
    else if (entry.circuit) delCircuit.mutate(entry.id)
    else delItem.mutate(entry.id)
  }
  const what = entry.circuit ? 'collection' : 'drill'
  const stuck = !mine && !entry.circuit && !!usedIn
  return (
    <>
      <span className="row lib-archived-btns">
        <button type="button" className="btn lib-edit-btn" aria-label={`Restore ${title}`} disabled={busy} onClick={() => archive.mutate({ id: entry.id, archived: false })} data-testid={`restore-${entry.id}`}>
          Restore
        </button>
        <button type="button" className="btn btn-danger lib-edit-btn" aria-label={`Delete ${title}`} aria-expanded={confirm} disabled={busy} onClick={() => setConfirm(!confirm)} data-testid={`delete-${entry.id}`}>
          Delete
        </button>
      </span>
      {confirm && (
        <div className="lib-confirm stack" role="group" aria-label={`Delete ${title}`} data-testid={`delete-${entry.id}-confirm`}>
          <p style={{ margin: 0 }}>
            {stuck
              ? `It’s in your collection “${usedIn}”, so it stays in your library. Take it out of that collection first.`
              : mine
              ? `Delete this ${what} for good? This can’t be undone.${entry.circuit ? ' Its drills stay in your library.' : ' It goes from your collections and anyone’s library who saved it.'}`
              : `Take this ${what} out of your library for good? Its maker keeps theirs.`}
          </p>
          <span className="row" style={{ gap: 8 }}>
            {!stuck && (
              <button type="button" className="btn btn-danger grow" disabled={busy} onClick={remove} data-testid={`delete-${entry.id}-yes`}>
                {busy ? 'Deleting…' : 'Yes, delete it'}
              </button>
            )}
            <button type="button" className="btn grow" disabled={busy} onClick={() => setConfirm(false)}>{stuck ? 'OK' : 'Keep it'}</button>
          </span>
          {failed && <p role="alert" className="muted" style={{ margin: 0 }}>That didn’t work. Please try again.</p>}
        </div>
      )}
    </>
  )
}
