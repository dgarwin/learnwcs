import { useState } from 'react'
import { useCircuitDrillsInLibrary, useFriends, useLibrary, useMe } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { filterLibrary, libraryOnly, practiceOnly, withAnyTag } from './filter.ts'
import { isMine } from './edit.ts'
import { sortLibrary, suggestions, type LibSort, type SortDir } from './assess.ts'
import { SearchAdd, TagsSort } from './LibraryControls.tsx'
import { useRecents } from './useRecents.ts'
import { BulkBar } from './BulkBar.tsx'
import { LibraryRow } from './LibraryRow.tsx'
import '../training/training.css'


/**
 * S19. Library: your drills and your circuits in one list, circuits marked in
 * gold, and nothing else. A circuit is a collection of your drills, so
 * its drills are always here too (useCircuitDrillsInLibrary). Search by name or
 * tag, filter by tags (any of those picked), sort six ways either way round
 * (starred first), and Add a drill, a collection or a bulk import.
 * A circuit opens its own page, with its drills in order and a Start button.
 * Editing something someone else made changes your own copy (edit.ts).
 * Long press a row (or right click) to pick: tap more rows, then Tag (add or
 * remove one) or Delete them all (BulkBar).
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
  /** Picking, after a long press: the ids picked. */
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const toggle = (id: string) => setPicked((p) => {
    const next = new Set(p ?? [])
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const names = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  if (me.data) names.set(me.data.id, 'Yours')
  const ownerName = (id: string) => names.get(id) ?? ''

  const entries = libraryOnly(library.data ?? [])
  const shown = sortLibrary(withAnyTag(filterLibrary(entries, { kind: 'all', tag: null, q }, ownerName), tags), sort, dir, rated)
  const suggested = new Set(suggestions(practiceOnly(entries), rated))

  return (
    <Screen name="library" title="Library">
      <SearchAdd q={q} onQ={setQ} />
      <TagsSort entries={entries} tags={tags} onTags={setTags} sort={sort} dir={dir} onSort={setSort} onDir={setDir} />

      {picked && (
        <BulkBar
          picked={entries.filter((e) => picked.has(e.id))}
          all={shown.length}
          meId={me.data?.id}
          onAll={() => setPicked(new Set(shown.map((e) => e.id)))}
          onDone={() => setPicked(null)}
        />
      )}
      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label="Drills and collections">
        {shown.map((l) => (
          <LibraryRow
            key={l.id} entry={l} owner={ownerName(l.item?.owner.id ?? l.circuit?.owner.id ?? '')} mine={isMine(l, me.data?.id)} rated={rated} suggested={suggested.has(l.id)}
            picking={!!picked} picked={!!picked?.has(l.id)} onPick={() => toggle(l.id)}
          />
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
