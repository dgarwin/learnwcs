// Someone else's studio, as a library: their public drills, collections and playlists in
// the same list as your own library (search, tags, sort), each with Save to put
// it in yours (or Saved, to take it out again).
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { useState } from 'react'
import type { LibraryEntry } from '../../data/client.ts'
import { useLibrary, useRemoveFromLibrary, useSaveToLibrary } from '../../data/hooks.ts'
import { isPublicCircuit, isPublicItem } from '../content/publicity.ts'
import { sortLibrary, type LibSort, type SortDir } from '../library/assess.ts'
import { filterLibrary, titleOf, withAnyTag } from '../library/filter.ts'
import { SearchAdd, TagsSort } from '../library/LibraryControls.tsx'
import { LibraryRow } from '../library/LibraryRow.tsx'
import { useRecents } from '../library/useRecents.ts'
import '../training/training.css'

/** Their public things, shaped like library entries (nothing of yours: no tags or star of your own). */
function asEntries(items: readonly WithId<ItemDoc>[], circuits: readonly WithId<CircuitDoc>[]): LibraryEntry[] {
  return [
    ...circuits.filter(isPublicCircuit).map((c): LibraryEntry => ({ id: c.id, kind: 'circuit', tags: [], savedAt: c.createdAt, circuit: c })),
    ...items.filter((it) => (it.type === 'drill' || it.type === 'playlist') && isPublicItem(it)).map((it): LibraryEntry => ({ id: it.id, kind: 'item', tags: [], savedAt: it.createdAt, item: it })),
  ]
}

export function TheirLibrary({ name, items, circuits }: { name: string; items: readonly WithId<ItemDoc>[]; circuits: readonly WithId<CircuitDoc>[] }) {
  const library = useLibrary()
  const save = useSaveToLibrary()
  const remove = useRemoveFromLibrary()
  const rated = useRecents()
  const [tags, setTags] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<LibSort>('created')
  const [dir, setDir] = useState<SortDir>('desc')
  const entries = asEntries(items, circuits)
  const shown = sortLibrary(withAnyTag(filterLibrary(entries, { kind: 'all', tag: null, q }), tags), sort, dir, rated)
  const saved = new Set(library.data?.map((l) => l.id))

  return (
    <section className="stack" style={{ gap: 8 }} aria-labelledby="their-library" data-testid="their-library">
      <h2 id="their-library">{name}’s drills and collections</h2>
      {entries.length > 0 && (
        <>
          <SearchAdd q={q} onQ={setQ} add={false} />
          <TagsSort entries={entries} tags={tags} onTags={setTags} sort={sort} dir={dir} onSort={setSort} onDir={setDir} />
        </>
      )}
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label={`${name}’s drills and collections`}>
        {shown.map((e) => {
          const title = titleOf(e)
          const isSaved = saved.has(e.id)
          const busy = (save.isPending && save.variables?.id === e.id) || (remove.isPending && remove.variables === e.id)
          return (
            <LibraryRow
              key={e.id}
              entry={e}
              owner={name}
              mine={false}
              rated={rated}
              suggested={false}
              action={
                <button
                  type="button"
                  className={isSaved ? 'btn lib-save is-saved' : 'btn lib-save'}
                  aria-pressed={isSaved}
                  aria-label={isSaved ? `${title}: saved to your library` : `Save ${title} to your library`}
                  disabled={busy || library.isPending}
                  onClick={() => (isSaved ? remove.mutate(e.id) : save.mutate({ kind: e.kind, id: e.id }))}
                  data-testid={`save-${e.id}`}
                >
                  {isSaved ? 'Saved' : 'Save'}
                </button>
              }
            />
          )
        })}
      </ul>
      {entries.length === 0 && <p className="muted" data-testid="library-empty">Nothing shared here yet.</p>}
      {entries.length > 0 && shown.length === 0 && <p className="muted" data-testid="library-empty">Nothing matches. Try another word or tag.</p>}
    </section>
  )
}
