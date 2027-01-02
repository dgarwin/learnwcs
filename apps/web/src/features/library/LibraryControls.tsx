import { useId, useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { LIB_SORT_DIR, LIB_SORT_LABEL, LIB_SORTS, type LibSort, type SortDir } from './assess.ts'
import { tagsOf } from './filter.ts'
import { SPECIAL_TAGS, isSpecialTag } from '@8bit/shared'

/** Search, and Add beside it (a drill, a collection, or a bulk import). */
export function SearchAdd({ q, onQ, add = true, placeholder = 'Search by name or #tag' }: { q: string; onQ: (q: string) => void; add?: boolean; placeholder?: string }) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="row lib-search-row">
      <label className="sr-only" htmlFor="library-q">{placeholder.replace('#', '')}</label>
      <input
        id="library-q"
        className="input grow"
        type="search"
        placeholder={placeholder}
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
export function TagsSort({ entries, tags, onTags, sort, dir, onSort, onDir, specialOnly = false, hideTags = false }: {
  entries: readonly LibraryEntry[]
  specialOnly?: boolean
  /** Sort only: the tags are picked elsewhere (Discover's row of five). */
  hideTags?: boolean
  tags: readonly string[]
  onTags: (t: string[]) => void
  sort: LibSort
  dir: SortDir
  onSort: (s: LibSort) => void
  onDir: (d: SortDir) => void
}) {
  const id = useId()
  const counts = new Map<string, number>()
  for (const e of entries) for (const t of tagsOf(e)) counts.set(t, (counts.get(t) ?? 0) + 1)
  const up = dir === 'asc'
  return (
    <div className="lib-filters" data-testid="library-filters">
      {!hideTags && <TagsPick counts={counts} tags={tags} onTags={onTags} specialOnly={specialOnly} testid="library-tags" />}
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
    </div>
  )
}

export interface PickOption { value: string; label: string; count?: number; special?: boolean }

/**
 * A field that opens a sheet to tick any number of options: the Library's
 * Tags, and Smart practice's Tags and Felt. Nothing ticked: `none` (any).
 */
export function PickMany({ title, options, picked, onPicked, none, testid, divideAfter }: {
  title: string
  options: readonly PickOption[]
  picked: readonly string[]
  onPicked: (v: string[]) => void
  none: string
  testid: string
  /** A line under this many options (the special tags). */
  divideAfter?: number
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const one = options.find((o) => o.value === picked[0])
  const label = picked.length === 0 ? none : picked.length === 1 ? one?.label ?? picked[0] : `${picked.length} ${title.toLowerCase()}`
  const toggle = (v: string) => onPicked(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])
  return (
    <div className="assess-field">
      <span id={`${id}-l`}>{title}</span>
      <button
        type="button"
        className={`input lib-tags-btn${picked.length ? ' is-on' : ''}`}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-l ${id}-v`}
        disabled={options.length === 0}
        onClick={() => setOpen(true)}
        data-testid={testid}
      >
        <span id={`${id}-v`}>{options.length === 0 ? `No ${title.toLowerCase()} yet` : label}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <Sheet
          title={title}
          onClose={() => setOpen(false)}
          testid={`${testid}-menu`}
          footer={(
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn grow" disabled={picked.length === 0} onClick={() => onPicked([])} data-testid={`${testid}-clear`}>Clear</button>
              <button type="button" className="btn btn-primary grow" onClick={() => setOpen(false)} data-testid={`${testid}-done`}>Done</button>
            </div>
          )}
        >
          <ul className="stack lib-tag-list" aria-label={`Show drills with any of these ${title.toLowerCase()}`}>
            {options.map((o, i) => (
              <li key={o.value} className={divideAfter !== undefined && i === divideAfter - 1 && options.length > divideAfter ? 'lib-tag-special-last' : undefined} data-special={o.special ? 'yes' : undefined}>
                <button type="button" role="checkbox" aria-checked={picked.includes(o.value)} className="row lib-tag-option" onClick={() => toggle(o.value)} data-testid={`${testid}-${o.value}`}>
                  <span className="lib-check" aria-hidden="true">{picked.includes(o.value) ? '✓' : ''}</span>
                  <span className="grow">{o.label}</span>
                  {o.count !== undefined && <span className="muted">{o.count}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  )
}

/** Tags: the special tags first, all five, then the rest by how many have them (none with `specialOnly`). */
export function TagsPick({ counts, tags, onTags, specialOnly = false, testid }: {
  counts: ReadonlyMap<string, number>
  tags: readonly string[]
  onTags: (t: string[]) => void
  specialOnly?: boolean
  testid: string
}) {
  const rest = specialOnly ? [] : [...counts.entries()].filter(([t]) => !isSpecialTag(t)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  const options = [...SPECIAL_TAGS, ...rest].map((t) => ({ value: t, label: `#${t}`, count: counts.get(t) ?? 0, special: isSpecialTag(t) }))
  return <PickMany title="Tags" options={options} picked={tags} onPicked={onTags} none="All tags" testid={testid} divideAfter={SPECIAL_TAGS.length} />
}
