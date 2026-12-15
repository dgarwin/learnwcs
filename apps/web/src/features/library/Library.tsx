import { useState } from 'react'
import { Link } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useFriends, useLibrary, useMe, useSaveToLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import {
  allTags, filterLibrary, KIND_LABEL, kindCounts, kindOf, KINDS, normTag, tagsOf, titleOf, type KindFilter,
} from './filter.ts'
import '../training/training.css'

const TYPE_LABEL = { drill: 'Drill', video: 'Video', song: 'Song', playlist: 'Playlist', note: 'Note' } as const
const MAX_TAG_CHIPS = 8

/** S19. Library: everything you've unlocked, with type filters, tags and search. Tap a thing to open or play it. */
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
    <Screen name="library" title="Library" action={<Link to="/library/add" className="btn">+ Add</Link>}>
      <label className="sr-only" htmlFor="library-q">Search your library</label>
      <input
        id="library-q"
        className="input"
        type="search"
        placeholder="Search your library"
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
        <div className="row wrap" style={{ gap: 6 }} role="group" aria-label="Tags">
          {tags.map((t) => (
            <button key={t} type="button" className="lib-tag" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              #{t}
            </button>
          ))}
        </div>
      )}

      <Status loading={library.isPending} error={library.error} />
      <ul className="stack" style={{ gap: 8 }} data-testid="library-list">
        {shown.map((l) => <Row key={l.id} entry={l} owner={ownerName(l.item?.owner.id ?? l.circuit?.owner.id ?? '')} />)}
      </ul>
      {library.data && shown.length === 0 && (
        <p className="muted" data-testid="library-empty">
          {entries.length === 0 ? 'Nothing here yet. Save things from studios, or add your own.' : 'Nothing matches. Try another word or tag.'}
        </p>
      )}

      <div className="grow" />
      <Link to="/circuits/new" className="btn btn-primary btn-block">Make a circuit</Link>
    </Screen>
  )
}

function Row({ entry, owner }: { entry: LibraryEntry; owner: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const save = useSaveToLibrary()
  const k = kindOf(entry)
  const title = titleOf(entry)
  const tags = tagsOf(entry)
  const type = entry.circuit
    ? `Circuit · ${entry.circuit.steps.length} ${entry.circuit.steps.length === 1 ? 'step' : 'steps'}`
    : entry.item ? TYPE_LABEL[entry.item.type] : 'Gone'
  const meta = [type, owner, ...tags.slice(0, 2).map((t) => `#${t}`)].filter(Boolean).join(' · ')
  const href = entry.circuit
    ? `/train/play?circuit=${encodeURIComponent(entry.circuit.id)}`
    : entry.item ? `/c/${encodeURIComponent(entry.item.id)}` : null

  const startEdit = () => {
    setDraft(entry.tags.map((t) => `#${t}`).join(' '))
    setEditing(true)
  }
  const submit = () => {
    const next = [...new Set(draft.split(/[\s,]+/).map(normTag).filter(Boolean))].slice(0, 10)
    save.mutate({ kind: entry.kind, id: entry.id, tags: next }, { onSuccess: () => setEditing(false) })
  }

  return (
    <li className="lib-row" data-testid={`lib-${entry.id}`}>
      <div className="row" style={{ gap: 8 }}>
        {href ? (
          <Link to={href} className="lib-main">
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <b className="lib-title">{title}</b>
              <span className="muted lib-meta">{meta}</span>
            </span>
            {k === 'drill' && <span className="smart-badge">Smart</span>}
          </Link>
        ) : (
          <span className="lib-main muted">{title}</span>
        )}
        <button type="button" className="btn lib-tag-btn" aria-expanded={editing} aria-label={`Tags for ${title}`} onClick={() => (editing ? setEditing(false) : startEdit())}>
          #
        </button>
      </div>
      {editing && (
        <form className="row" style={{ gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); submit() }}>
          <label className="sr-only" htmlFor={`tags-${entry.id}`}>Your tags for {title}</label>
          <input id={`tags-${entry.id}`} className="input grow" value={draft} placeholder="#triples #styling" onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" className="btn" disabled={save.isPending}>Save</button>
        </form>
      )}
    </li>
  )
}
