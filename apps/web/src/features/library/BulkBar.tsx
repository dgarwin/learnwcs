import { useState } from 'react'
import type { LibraryEntry } from '../../data/client.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { useBulkDelete, useBulkTag, useBulkVisibility, type Visibility } from './bulk.ts'
import { isMine } from './edit.ts'
import { tagsOf } from './filter.ts'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** "2 drills and 1 collection". */
const what = (es: readonly LibraryEntry[]) => {
  const c = es.filter((e) => e.circuit).length
  const d = es.length - c
  return [d ? count(d, 'drill') : '', c ? count(c, 'collection') : ''].filter(Boolean).join(' and ') || 'nothing'
}

/** Picking in the library (after a long press): how many, Tag, Delete, Done. */
export function BulkBar({ picked, all, meId, onAll, onDone }: {
  picked: LibraryEntry[]; all: number; meId: string | undefined; onAll: () => void; onDone: () => void
}) {
  const [open, setOpen] = useState<'tag' | 'share' | 'delete' | null>(null)
  const n = picked.length
  return (
    <div className="lib-bulk card" role="region" aria-label="Picked" data-testid="library-bulk">
      <b className="grow" role="status" data-testid="bulk-count">{n} picked</b>
      {n < all && <button type="button" className="chip" onClick={onAll} data-testid="bulk-all">All</button>}
      <button type="button" className="chip" disabled={!n} onClick={() => setOpen('tag')} data-testid="bulk-tag">Tag</button>
      <button type="button" className="chip" disabled={!n} onClick={() => setOpen('share')} data-testid="bulk-share">Visibility</button>
      <button type="button" className="chip lib-bulk-delete" disabled={!n} onClick={() => setOpen('delete')} data-testid="bulk-delete">Delete</button>
      <button type="button" className="chip" onClick={onDone} data-testid="bulk-done">Done</button>
      {open === 'tag' && <TagSheet picked={picked} meId={meId} onClose={() => setOpen(null)} />}
      {open === 'share' && <VisibilitySheet picked={picked} meId={meId} onClose={() => setOpen(null)} />}
      {open === 'delete' && <DeleteSheet picked={picked} meId={meId} onClose={() => setOpen(null)} onDeleted={onDone} />}
    </div>
  )
}

function TagSheet({ picked, meId, onClose }: { picked: LibraryEntry[]; meId: string | undefined; onClose: () => void }) {
  const [tag, setTag] = useState('')
  const [msg, setMsg] = useState('')
  const run = useBulkTag()
  const theirs = [...new Set(picked.flatMap(tagsOf))].sort()
  const go = async (add: boolean) => {
    const r = await run.mutateAsync({ entries: picked, tag, add, meId })
    const done = `${add ? 'Added to' : 'Removed from'} ${r.changed} of ${picked.length}.`
    setMsg(r.full ? `${done} ${r.full} already had 10 tags.` : done)
    setTag('')
  }
  return (
    <Sheet title={`Tag ${what(picked)}`} onClose={onClose} testid="bulk-tag-sheet">
      <label className="label" htmlFor="bulk-tag-input">Tag</label>
      <input id="bulk-tag-input" className="input" value={tag} maxLength={24} placeholder="footwork" autoCapitalize="none" onChange={(e) => setTag(e.target.value)} />
      {theirs.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} aria-label="Tags they have">
          {theirs.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={tag === t} onClick={() => setTag(t)}>#{t}</button>
          ))}
        </div>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary grow" disabled={!tag.trim() || run.isPending} onClick={() => void go(true)} data-testid="bulk-tag-add">Add tag</button>
        <button type="button" className="btn grow" disabled={!tag.trim() || run.isPending} onClick={() => void go(false)} data-testid="bulk-tag-remove">Remove tag</button>
      </div>
      {msg && <p className="muted" role="status" data-testid="bulk-tag-msg" style={{ margin: 0 }}>{msg}</p>}
      {run.isError && <p role="alert" style={{ margin: 0 }}>That didn’t save. Try again.</p>}
    </Sheet>
  )
}

const VIS: { to: Visibility; label: string; hint: string }[] = [
  { to: 'public', label: 'Public', hint: 'On your profile; anyone with the link can see it.' },
  { to: 'private', label: 'Private', hint: 'Just you. Share links stop working.' },
  { to: 'discover', label: 'On Discover', hint: 'Public, and found by dancers in Discover.' },
  { to: 'undiscover', label: 'Off Discover', hint: 'Still public, not in Discover.' },
]

function VisibilitySheet({ picked, meId, onClose }: { picked: LibraryEntry[]; meId: string | undefined; onClose: () => void }) {
  const run = useBulkVisibility()
  const [msg, setMsg] = useState('')
  const mine = picked.filter((e) => isMine(e, meId))
  const go = async (to: Visibility, label: string) => {
    const r = await run.mutateAsync({ entries: picked, to, meId })
    setMsg(`${label}: ${r.changed} changed${r.changed < mine.length ? `, ${mine.length - r.changed} already were` : ''}.`)
  }
  return (
    <Sheet title={`Visibility of ${what(picked)}`} onClose={onClose} testid="bulk-share-sheet">
      {mine.length < picked.length && (
        <p className="muted" style={{ margin: 0 }} data-testid="bulk-share-skip">
          {mine.length ? `Only the ${what(mine)} you made change.` : 'You didn’t make any of these, so their visibility isn’t yours to change.'}
        </p>
      )}
      {mine.length > 0 && VIS.map((v) => (
        <button key={v.to} type="button" className="btn btn-block lib-vis" disabled={run.isPending} onClick={() => void go(v.to, v.label)} data-testid={`bulk-${v.to}`}>
          <b>{v.label}</b>
          <small className="muted">{v.hint}</small>
        </button>
      ))}
      {msg && <p className="muted" role="status" data-testid="bulk-share-msg" style={{ margin: 0 }}>{msg}</p>}
      {run.isError && <p role="alert" style={{ margin: 0 }}>Some of it didn’t save. Try again.</p>}
    </Sheet>
  )
}

function DeleteSheet({ picked, meId, onClose, onDeleted }: { picked: LibraryEntry[]; meId: string | undefined; onClose: () => void; onDeleted: () => void }) {
  const run = useBulkDelete()
  const mine = picked.filter((e) => isMine(e, meId))
  const others = picked.filter((e) => !isMine(e, meId))
  return (
    <Sheet
      title={`Delete ${what(picked)}?`}
      onClose={onClose}
      testid="bulk-delete-sheet"
      footer={
        <div className="stack" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-block btn-danger"
            disabled={run.isPending}
            onClick={async () => {
              await run.mutateAsync({ entries: picked, meId })
              onDeleted()
            }}
            data-testid="bulk-delete-yes"
          >
            {run.isPending ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button type="button" className="btn btn-block" onClick={onClose}>Cancel</button>
        </div>
      }
    >
      {mine.length > 0 && <p style={{ margin: 0 }} data-testid="bulk-delete-mine">{what(mine)} you made: gone for good, from your studio and from anyone’s library who saved {mine.length === 1 ? 'it' : 'them'}.</p>}
      {others.length > 0 && <p style={{ margin: 0 }} data-testid="bulk-delete-others">{what(others)} someone else made: taken out of your library.</p>}
      {run.isError && <p role="alert" style={{ margin: 0 }}>Some of it didn’t delete. Try again.</p>}
    </Sheet>
  )
}
