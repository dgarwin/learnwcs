// Other dancers' public drills, collections and playlists, listed the way your
// library is (search, tags, sort, the same rows), each with Save to put it in
// yours (or Saved, to take it out again). Someone's studio and Discover use it.
import { SPECIAL_TAGS } from '@8bit/shared'
import { useState, type ReactNode } from 'react'
import type { LibraryEntry } from '../../data/client.ts'
import { useLibrary, useRemoveFromLibrary, useSaveToLibrary } from '../../data/hooks.ts'
import { sortLibrary, type LibSort, type SortDir } from './assess.ts'
import { filterLibrary, titleOf, withAnyTag } from './filter.ts'
import { SearchAdd, TagsSort } from './LibraryControls.tsx'
import { LibraryRow } from './LibraryRow.tsx'
import { useRecents } from './useRecents.ts'
import '../training/training.css'

export function PublicList({ label, entries, ownerOf, badge, empty, loaded = true, specialOnly = false }: {
  /** Filter by the special tags only (Discover). */
  specialOnly?: boolean
  /** The list's accessible name. */
  label: string
  entries: readonly LibraryEntry[]
  /** Who made each one, as the row says it. */
  ownerOf: (e: LibraryEntry) => string
  /** Something more on a row's badges (Discover: the Top drill mark). */
  badge?: (e: LibraryEntry) => ReactNode
  empty: string
  loaded?: boolean
}) {
  const library = useLibrary()
  const save = useSaveToLibrary()
  const remove = useRemoveFromLibrary()
  const rated = useRecents()
  const [tags, setTags] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<LibSort>('created')
  const [dir, setDir] = useState<SortDir>('desc')
  const shown = sortLibrary(withAnyTag(filterLibrary(entries, { kind: 'all', tag: null, q }, (id) => {
    const e = entries.find((x) => (x.item?.owner.id ?? x.circuit?.owner.id) === id)
    return e ? ownerOf(e) : ''
  }, specialOnly), tags), sort, dir, rated)
  const saved = new Set(library.data?.map((l) => l.id))

  return (
    <>
      <SearchAdd q={q} onQ={setQ} add={false} placeholder={specialOnly ? 'Search by name or creator' : undefined} />
      {/* Discover: the five Discover tags, always there, one tap each (any of them shows). */}
      {specialOnly && (
        <div className="row key-tags discover-tags" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Discover tags" data-testid="discover-tags">
          {SPECIAL_TAGS.map((t) => {
            const on = tags.includes(t)
            return (
              <button key={t} type="button" className="chip" aria-pressed={on} data-testid={`discover-tag-${t}`}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>
                #{t}
              </button>
            )
          })}
        </div>
      )}
      {entries.length > 0 && <TagsSort entries={entries} specialOnly={specialOnly} tags={tags} onTags={setTags} sort={sort} dir={dir} onSort={setSort} onDir={setDir} hideTags={specialOnly} />}
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list" aria-label={label}>
        {shown.map((e) => {
          const title = titleOf(e)
          const isSaved = saved.has(e.id)
          const busy = (save.isPending && save.variables?.id === e.id) || (remove.isPending && remove.variables === e.id)
          return (
            <LibraryRow
              key={e.id}
              entry={e}
              owner={ownerOf(e)}
              mine={false}
              rated={rated}
              suggested={false}
              badge={badge?.(e)}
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
      {loaded && entries.length === 0 && <p className="muted" data-testid="library-empty">{empty}</p>}
      {entries.length > 0 && shown.length === 0 && <p className="muted" data-testid="library-empty">Nothing matches. Try another word or tag.</p>}
    </>
  )
}
