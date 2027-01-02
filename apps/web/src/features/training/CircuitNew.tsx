import { DeleteThing } from '../../ui/DeleteThing.tsx'
import { InfoTip } from '../../ui/InfoTip.tsx'
import { circuitPublicity, isPublicCircuit } from '../content/publicity.ts'
import { useGoBack } from '../../ui/back.ts'
import { isSpecialTag, SongUrl, SPECIAL_TAGS, type CircuitDoc, type ItemDoc, type WithId } from '@8bit/shared'
import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuit, useDeleteCircuit, useFriends, useItem, useLibrary, useMe, useRemoveFromLibrary, useSaveCircuit, useSaveItem, useSaveToLibrary } from '../../data/hooks.ts'
import { RecentBadge } from '../library/AssessParts.tsx'
import { useRecents } from '../library/useRecents.ts'
import { parseVideo } from '../../media/video.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { addTag, MAX_TAGS, removeTag } from '../library/addContentForm.ts'
import { entryTagsFor, startTags } from '../library/edit.ts'
import { filterLibrary, isDrill } from '../library/filter.ts'
import { stepSeconds } from './plan.ts'
import './training.css'

interface Draft {
  key: number
  itemId: string
  /** Known when it came from my library; a step of someone else's circuit is loaded as it shows. */
  item?: WithId<ItemDoc>
  seconds: number
}

const MAX_STEPS = 30

/**
 * S21. /circuits/new builds a circuit, and /circuits/new?edit=<id> changes
 * one. A circuit is strictly a collection of drills: drills from your library
 * (or new ones made right here) in order, each with its own length (the total
 * is always the sum), a name, and your tags. Yours change in place. Someone
 * else's (a coach's starter circuit, a friend's) keeps your tag changes on your
 * library entry; any other change saves your own copy in its place (edit.ts).
 * Training is its own thing, so there is no studio switch here: like your
 * drills, friends can find your circuits in your studio.
 */
export function CircuitNew() {
  const [params] = useSearchParams()
  const editId = params.get('edit') ?? ''
  const circuit = useCircuit(editId)
  const library = useLibrary()
  const me = useMe()
  if (!editId) return <CircuitEditor />
  if (circuit.isPending || library.isPending || me.isPending) return <Screen name="circuit-new" title="Edit collection" back="/library"><Status loading /></Screen>
  const c = circuit.data
  const entry = library.data?.find((l) => l.kind === 'circuit' && l.id === editId)
  const mine = !!c && c.owner.kind === 'user' && c.owner.id === me.data?.id
  if (!c || (!mine && !entry)) {
    return (
      <Screen name="circuit-new" title="Can’t edit this" back="/library">
        <p className="muted">This collection isn’t in your library any more.</p>
      </Screen>
    )
  }
  return <CircuitEditor key={c.id} circuit={c} entry={entry} mine={mine} />
}

function CircuitEditor({ circuit, entry, mine = true }: { circuit?: WithId<CircuitDoc>; entry?: LibraryEntry; mine?: boolean }) {
  const goBack = useGoBack('/library')
  const me = useMe()
  const library = useLibrary()
  const friends = useFriends()
  const saveCircuit = useSaveCircuit()
  const saveToLibrary = useSaveToLibrary()
  const removeFromLibrary = useRemoveFromLibrary()
  const fromLibrary = new Map((library.data ?? []).flatMap((l) => (l.item ? [[l.item.id, l.item] as const] : [])))
  const [name, setName] = useState(circuit?.name ?? '')
  const [steps, setSteps] = useState<Draft[]>(() =>
    (circuit?.steps ?? []).map((s, i) => ({ key: i + 1, itemId: s.itemId, item: fromLibrary.get(s.itemId), seconds: s.seconds })))
  const [tags, setTags] = useState<string[]>(() => startTags([], entry?.tags ?? []))
  const [tagDraft, setTagDraft] = useState('')
  const [song, setSong] = useState(circuit?.song ?? '')
  const songOk = !song.trim() || SongUrl.safeParse(song.trim()).success
  const [picking, setPicking] = useState(false)
  const [nextKey, setNextKey] = useState((circuit?.steps.length ?? 0) + 1)
  const [error, setError] = useState<string | null>(null)

  const owners = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  const whose = (it: ItemDoc) => (it.owner.id === me.data?.id ? 'Yours' : owners.get(it.owner.id) ?? '')
  // A circuit is a collection of drills: only drills can go in.
  const drills = (library.data ?? []).flatMap((l) => (l.item && isDrill(l.item) ? [l.item] : []))

  const addMany = (chosen: WithId<ItemDoc>[]) => {
    const room = chosen.slice(0, MAX_STEPS - steps.length)
    setSteps((s) => [...s, ...room.map((item, i) => ({ key: nextKey + i, itemId: item.id, item, seconds: stepSeconds(item) }))])
    setNextKey((k) => k + room.length)
    setPicking(false)
  }
  const move = (i: number, by: -1 | 1) => setSteps((s) => {
    const j = i + by
    if (j < 0 || j >= s.length) return s
    const next = [...s]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const remove = (i: number) => setSteps((s) => s.filter((_, k) => k !== i))
  const commitTag = (raw = tagDraft) => {
    setTags((t) => addTag(t, raw).tags)
    setTagDraft('')
  }

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError('Give it a name first.')
    if (steps.length === 0) return setError('Add at least one drill.')
    if (!songOk) return setError('That song link isn’t a Spotify song, album or playlist.')
    const allTags = tagDraft.trim() ? addTag(tags, tagDraft).tags : tags
    // Yours keeps whether it's public; a new one, or your copy of someone else's, starts private.
    const input = { name: name.trim(), ...circuitPublicity(!!circuit && mine && isPublicCircuit(circuit)), steps: steps.map((s) => ({ itemId: s.itemId, seconds: s.seconds })), ...(song.trim() ? { song: song.trim() } : {}) }
    try {
      if (circuit && !mine) {
        // Someone else's: only tags changed keeps theirs; anything else is my own copy in its place.
        const same = input.name === circuit.name && JSON.stringify(input.steps) === JSON.stringify(circuit.steps) && (input.song ?? '') === (circuit.song ?? '')
        const entryTags = same ? entryTagsFor([], allTags) : null
        if (entryTags) {
          await saveToLibrary.mutateAsync({ kind: 'circuit', id: circuit.id, tags: entryTags })
        } else {
          const copy = await saveCircuit.mutateAsync({ input })
          await saveToLibrary.mutateAsync({ kind: 'circuit', id: copy.id, tags: allTags })
          await removeFromLibrary.mutateAsync(circuit.id)
        }
      } else {
        const c = await saveCircuit.mutateAsync({ input, circuitId: circuit?.id })
        // Yours shows in your library and on Practice, with your tags.
        await saveToLibrary.mutateAsync({ kind: 'circuit', id: c.id, tags: allTags })
      }
      // Back where you started (your library, or Train).
      goBack()
    } catch {
      setError('We couldn’t save it just now. Try again in a moment.')
    }
  }
  const busy = saveCircuit.isPending || saveToLibrary.isPending || removeFromLibrary.isPending

  return (
    <Screen name="circuit-new" title={circuit ? 'Edit collection' : 'New collection'} back="/library">
      {circuit && !mine && (
        <p className="muted content-hint" data-testid="copy-note">
          Someone else made this. Your tags are just for you; any other change saves your own copy in your library, and theirs stays as it is.
        </p>
      )}
      <label className="field">
        <span className="label" style={{ color: 'var(--chalk)' }}>Name</span>
        <input className="input" value={name} maxLength={60} placeholder="Morning triples" onChange={(e) => setName(e.target.value)} />
      </label>

      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 className="label" style={{ color: 'var(--chalk)' }}>Drills, in order</h2>
        <span className="circuit-total" data-testid="circuit-total" aria-live="polite">{steps.length} {steps.length === 1 ? 'drill' : 'drills'}</span>
      </div>

      <ol className="stack steps" style={{ gap: 8 }} data-testid="circuit-steps">
        {steps.map((s, i) => (
          <StepRow
            key={s.key}
            step={s}
            n={i + 1}
            last={i === steps.length - 1}
            whose={whose}
            onRemove={() => remove(i)}
            onMove={(by) => move(i, by)}
          />
        ))}
      </ol>

      {picking ? (
        <DrillPicker
          drills={drills}
          loading={library.isPending}
          room={MAX_STEPS - steps.length}
          whose={whose}
          onAdd={addMany}
          onClose={() => setPicking(false)}
        />
      ) : (
        <button type="button" className="add-step" onClick={() => setPicking(true)} disabled={steps.length >= MAX_STEPS} data-testid="circuit-add-drills">
          + Add drills
        </button>
      )}

      <div className="field">
        <span className="label-row">
          <label htmlFor="circuit-song" className="label">Song (optional)</label>
          <InfoTip label="Song">A Spotify song, album or playlist to practise the whole collection to. It shows first when you start, with Continue. In Spotify, tap Share, then Copy link.</InfoTip>
        </span>
        <input
          id="circuit-song"
          className="input"
          type="url"
          inputMode="url"
          autoComplete="off"
          value={song}
          placeholder="https://open.spotify.com/playlist/…"
          aria-invalid={!songOk}
          onChange={(e) => setSong(e.target.value)}
          data-testid="circuit-song-url"
        />
        {!songOk && <span className="field-error">Paste a Spotify song, album or playlist link.</span>}
      </div>

      {/* Tags as on a drill: Discover's five, tap to choose; then any of your own. */}
      <div className="field" role="group" aria-labelledby="circuit-key-tags">
        <span className="label-row">
          <span id="circuit-key-tags" className="label">Discover tags</span>
          <InfoTip label="Discover tags">Discover tags are designed to capture most things to train and are necessary for a drill to show up under Discover.</InfoTip>
        </span>
        <div className="row key-tags" style={{ gap: 8, flexWrap: 'wrap' }}>
          {SPECIAL_TAGS.map((t) => {
            const on = tags.includes(t)
            return (
              <button key={t} type="button" className="chip" aria-pressed={on} data-testid={`circuit-key-tag-${t}`}
                disabled={!on && tags.length >= MAX_TAGS}
                onClick={() => setTags((x) => (on ? removeTag(x, t) : [...x, t]))}>
                #{t}
              </button>
            )
          })}
        </div>
      </div>

      <div className="field">
        <span className="label-row">
          <label htmlFor="circuit-tag" className="label">Other tags</label>
          <InfoTip label="Other tags">Add any custom tags you like to help organize content.</InfoTip>
        </span>
        {tags.some((t) => !isSpecialTag(t)) && (
          <ul className="tag-list" aria-label="Chosen tags" data-testid="circuit-tags">
            {tags.filter((t) => !isSpecialTag(t)).map((t) => (
              <li key={t}>
                <button type="button" className="tag-chip" aria-label={`Remove tag ${t}`} onClick={() => setTags((x) => removeTag(x, t))}>
                  #{t} <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="row" style={{ gap: 8 }}>
          <input
            id="circuit-tag"
            className="input grow"
            value={tagDraft}
            placeholder="warmup"
            disabled={tags.length >= MAX_TAGS}
            onChange={(e) => {
              const v = e.target.value
              if (/[,\s]$/.test(v) && v.trim()) commitTag(v)
              else setTagDraft(v)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitTag()
              }
            }}
          />
          <button type="button" className="btn" onClick={() => commitTag()} disabled={!tagDraft.trim() || tags.length >= MAX_TAGS}>Add tag</button>
        </div>
      </div>

      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="grow" />
      <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={busy || !name.trim() || steps.length === 0}>
        {busy ? 'Saving…' : circuit ? 'Save changes' : 'Save collection'}
      </button>
      {circuit && mine && <DeleteCollection id={circuit.id} name={circuit.name} />}
    </Screen>
  )
}

function StepRow({ step, n, last, whose, onRemove, onMove }: {
  step: Draft; n: number; last: boolean; whose: (it: ItemDoc) => string
  onRemove: () => void; onMove: (by: -1 | 1) => void
}) {
  const fetched = useItem(step.item ? '' : step.itemId)
  const item = step.item ?? fetched.data ?? undefined
  const title = item?.title ?? (fetched.isPending ? 'Loading…' : 'Something no longer shared')
  return (
    <li className="step-row" data-testid={`step-${n}`}>
      <div className="row" style={{ gap: 10 }}>
        <span className="step-n" aria-hidden="true">{n}</span>
        <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
          <b className="step-title">{title}</b>
          {item && whose(item) && <span className="muted step-meta">{whose(item)}</span>}
        </span>
        <button type="button" className="icon-btn" aria-label={`Remove ${title}`} onClick={onRemove}>✕</button>
      </div>
      <div className="row step-controls">
        <button type="button" className="icon-btn" aria-label={`Move ${title} up`} disabled={n === 1} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="icon-btn" aria-label={`Move ${title} down`} disabled={last} onClick={() => onMove(1)}>↓</button>
      </div>
    </li>
  )
}

/**
 * Adding drills to a circuit: tick as many as you like (search by name or
 * #tag), then add them in the order ticked. A drill you haven't made yet can
 * be made right here, and it goes into your library too.
 */
function DrillPicker({ drills, loading, room, whose, onAdd, onClose }: {
  drills: WithId<ItemDoc>[]; loading: boolean; room: number; whose: (it: ItemDoc) => string
  onAdd: (chosen: WithId<ItemDoc>[]) => void; onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [making, setMaking] = useState(false)
  const rated = useRecents()
  const byId = new Map(drills.map((d) => [d.id, d]))
  const shown = filterLibrary(drills.map((d) => ({ kind: 'item' as const, id: d.id, tags: [], savedAt: '', item: d })), { kind: 'all', tag: null, q })
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < room ? [...c, id] : c))
  const add = () => onAdd(chosen.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])))

  return (
    <section className="card stack drill-picker" style={{ gap: 8 }} aria-labelledby="pick-title" data-testid="drill-picker">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 id="pick-title" className="label" style={{ color: 'var(--chalk)' }}>Add drills</h2>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
      {making ? (
        <NewDrill onMade={(d) => onAdd([...chosen.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), d])} onCancel={() => setMaking(false)} />
      ) : (
        <>
          {drills.length > 0 && (
            <input className="input" type="search" placeholder="Search by name or #tag" aria-label="Search your drills" value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          {!loading && drills.length === 0 && <p className="muted" data-testid="circuit-empty">No drills in your library yet. Make one below.</p>}
          <ul className="list" data-testid="circuit-candidates">
            {shown.map((e) => {
              const it = e.item!
              const at = chosen.indexOf(it.id)
              return (
                <li key={it.id}>
                  <button type="button" className={at >= 0 ? 'pick-item pick-on' : 'pick-item'} aria-pressed={at >= 0} onClick={() => toggle(it.id)}>
                    <span className="pick-check" aria-hidden="true">{at >= 0 ? at + 1 : ''}</span>
                    <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
                      <b className="step-title">{it.title}</b>
                      {whose(it) && <span className="muted step-meta">{whose(it)}</span>}
                      <RecentBadge r={rated[it.id]} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn grow" onClick={() => setMaking(true)} data-testid="picker-new-drill">+ New drill</button>
            <button type="button" className="btn btn-primary grow" disabled={chosen.length === 0} onClick={add} data-testid="picker-add">
              {chosen.length === 0 ? 'Tick drills to add' : `Add ${chosen.length} ${chosen.length === 1 ? 'drill' : 'drills'}`}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** A quick new drill, made without leaving the circuit: a name, how to do it, and a link (a video, photo or doc) if there is one. */
function NewDrill({ onMade, onCancel }: { onMade: (d: WithId<ItemDoc>) => void; onCancel: () => void }) {
  const saveItem = useSaveItem()
  const toLibrary = useSaveToLibrary()
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const video = parseVideo(link)
  const [error, setError] = useState<string | null>(null)
  const busy = saveItem.isPending || toLibrary.isPending
  const make = async () => {
    setError(null)
    try {
      // Training stays out of your studio until you put it there.
      const d = await saveItem.mutateAsync({
        input: { type: 'drill', ...(video ? { url: video.url, provider: video.provider } : {}), title: title.trim(), ...(text.trim() ? { text: text.trim() } : {}), tags: [], inStudio: false, visibility: 'private' },
      })
      await toLibrary.mutateAsync({ kind: 'item', id: d.id, tags: [] })
      onMade(d)
    } catch {
      setError('That didn’t save. Please try again.')
    }
  }
  const linkId = useId()
  return (
    <div className="stack" style={{ gap: 8 }} data-testid="new-drill">
      <div className="field">
        <span className="label-row">
          <label htmlFor={linkId} className="label" style={{ color: 'var(--chalk)' }}>Link (optional)</label>
          <InfoTip label="Link">A video, photo or doc: YouTube, Instagram, TikTok, Vimeo, Google Drive or Photos, or any web page.</InfoTip>
        </span>
        <input id={linkId} className="input" type="url" inputMode="url" autoComplete="off" value={link} placeholder="https://youtu.be/…" onChange={(e) => setLink(e.target.value)} data-testid="new-drill-video" />
        {link.trim() && !video && <span className="field-error">That isn’t a web link. Paste the whole link, starting with https://</span>}
      </div>
      <label className="field">
        <span className="label" style={{ color: 'var(--chalk)' }}>Drill name</span>
        <input className="input" value={title} maxLength={100} placeholder="Anchor triples" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span className="label" style={{ color: 'var(--chalk)' }}>Instructions (optional)</span>
        <textarea className="input" rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn grow" onClick={onCancel}>Back</button>
        <button type="button" className="btn btn-primary grow" disabled={busy || !title.trim() || (!!link.trim() && !video)} onClick={() => void make()} data-testid="new-drill-save">
          {busy ? 'Saving…' : 'Make and add'}
        </button>
      </div>
    </div>
  )
}

/** A collection you made: delete it. Its drills stay in your library. */
export function DeleteCollection({ id, name }: { id: string; name: string }) {
  const del = useDeleteCircuit()
  const navigate = useNavigate()
  return (
    <DeleteThing
      what="collection"
      name={name}
      note="Its drills stay in your library."
      testid="delete-collection"
      onDelete={async () => {
        await del.mutateAsync(id)
        void navigate('/library', { replace: true })
      }}
    />
  )
}
