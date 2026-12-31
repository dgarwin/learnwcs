import { useId, useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { LIB_SORT_DIR, LIB_SORT_LABEL, LIB_SORTS, type LibSort, type SortDir } from './assess.ts'
import { tagsOf } from './filter.ts'
import { SPECIAL_TAGS, isSpecialTag } from '@8bit/shared'

/** Search, and Add beside it (a drill, a collection, or a bulk import). */
export function SearchAdd({ q, onQ, add = true }: { q: string; onQ: (q: string) => void; add?: boolean }) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="row lib-search-row">
      <label className="sr-only" htmlFor="library-q">Search by name or tag</label>
      <input
        id="library-q"
        className="input grow"
        type="search"
        placeholder="Search by name or #tag"
        value={q}
        onChange={(e) => onQ(e.target.value)}
        data-testid="library-search"
      />
      {add && <button type="button" className="btn btn-primary lib-add" aria-haspopup="dialog" onClick={() => setAdding(true)} data-testid="library-add">+ Add</button>}
      {adding && (
        <Sheet title="Add to your library" onClose={() => setAdding(false)} testid="library-add-menu">
          <div className="stack" style={{ gap: 8 }}>
            <Link to="/library/add?for=train" className="btn btn-block" data-testid="library-add-drill">Drill</Link>
            <Link to="/circuits/new" className="btn btn-block" data-testid="library-add-circuit">Collection</Link>
            <Link to="/library/playlist" className="btn btn-block" data-testid="library-add-playlist">Playlist</Link>
            <Link to="/library/import" className="btn btn-block" data-testid="library-import">Bulk import</Link>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/**
 * Tags (pick any number: things with any of them show), Sort, and which way
 * round. The special tags always come first, all five; `specialOnly` (Discover)
 * offers nothing else.
 */
export function TagsSort({ entries, tags, onTags, sort, dir, onSort, onDir, specialOnly = false }: {
  entries: readonly LibraryEntry[]
  specialOnly?: boolean
  tags: readonly string[]
  onTags: (t: string[]) => void
  sort: LibSort
  dir: SortDir
  onSort: (s: LibSort) => void
  onDir: (d: SortDir) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const counts = new Map<string, number>()
  for (const e of entries) for (const t of tagsOf(e)) counts.set(t, (counts.get(t) ?? 0) + 1)
  const rest = specialOnly ? [] : [...counts.entries()].filter(([t]) => !isSpecialTag(t)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  const all = [...SPECIAL_TAGS, ...rest]
  const label = tags.length === 0 ? 'All tags' : tags.length === 1 ? `#${tags[0]}` : `${tags.length} tags`
  const toggle = (t: string) => onTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])
  const up = dir === 'asc'
  return (
    <div className="lib-filters" data-testid="library-filters">
      <div className="assess-field">
        <span id={`${id}-tags`}>Tags</span>
        <button
          type="button"
          className={`input lib-tags-btn${tags.length ? ' is-on' : ''}`}
          aria-haspopup="dialog"
          aria-labelledby={`${id}-tags ${id}-tags-v`}
          disabled={all.length === 0}
          onClick={() => setOpen(true)}
          data-testid="library-tags"
        >
          <span id={`${id}-tags-v`}>{all.length === 0 ? 'No tags yet' : label}</span>
          <span aria-hidden="true">▾</span>
        </button>
      </div>
      <label className="assess-field" htmlFor={`${id}-sort`}>
        <span>Sort</span>
        <select id={`${id}-sort`} className="input" value={sort} onChange={(e) => { const s = e.target.value as LibSort; onSort(s); onDir(LIB_SORT_DIR[s]) }} data-testid="sort-by">
          {LIB_SORTS.map((s) => <option key={s} value={s}>{LIB_SORT_LABEL[s]}</option>)}
        </select>
      </label>
      <button
        type="button"
        className="btn lib-dir"
        aria-label={up ? 'Ascending: tap for descending' : 'Descending: tap for ascending'}
        onClick={() => onDir(up ? 'desc' : 'asc')}
        data-testid="sort-dir"
        data-dir={dir}
      >
        <span aria-hidden="true">{up ? '↑' : '↓'}</span>
      </button>
      {open && (
        <Sheet
          title="Tags"
          onClose={() => setOpen(false)}
          testid="library-tags-menu"
          footer={(
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn grow" disabled={tags.length === 0} onClick={() => onTags([])} data-testid="library-tags-clear">Clear</button>
              <button type="button" className="btn btn-primary grow" onClick={() => setOpen(false)} data-testid="library-tags-done">Done</button>
            </div>
          )}
        >
          <ul className="stack lib-tag-list" aria-label="Show things with any of these tags">
            {all.map((t, i) => (
              <li key={t} className={i === SPECIAL_TAGS.length - 1 && rest.length > 0 ? 'lib-tag-special-last' : undefined} data-special={isSpecialTag(t) ? 'yes' : undefined}>
                <button type="button" role="checkbox" aria-checked={tags.includes(t)} className="row lib-tag-option" onClick={() => toggle(t)}>
                  <span className="lib-check" aria-hidden="true">{tags.includes(t) ? '✓' : ''}</span>
                  <span className="grow">#{t}</span>
                  <span className="muted">{counts.get(t) ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  )
}
