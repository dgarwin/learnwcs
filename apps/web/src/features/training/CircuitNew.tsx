import { useGoBack } from '../../ui/back.ts'
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { LibraryEntry } from '../../data/client.ts'
import { useCircuit, useFriends, useItem, useLibrary, useMe, useRemoveFromLibrary, useSaveCircuit, useSaveToLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { addTag, MAX_TAGS, removeTag } from '../library/addContentForm.ts'
import { entryTagsFor, startTags } from '../library/edit.ts'
import { clock, lengthLabel, STEP_MAX_SEC, STEP_MIN_SEC, stepSeconds, totalSeconds } from './plan.ts'
import './training.css'

interface Draft {
  key: number
  itemId: string
  /** Known when it came from my library; a step of someone else's circuit is loaded as it shows. */
  item?: WithId<ItemDoc>
  seconds: number
}

const TYPE_LABEL: Record<ItemDoc['type'], string> = { video: 'Video', song: 'Song', playlist: 'Playlist', note: 'Note', drill: 'Drill' }
const NUDGE = 15
const MAX_STEPS = 30

/**
 * S21. /circuits/new builds a circuit, and /circuits/new?edit=<id> changes
 * one: steps from your library in order, each with its own length (the total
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
  if (circuit.isPending || library.isPending || me.isPending) return <Screen name="circuit-new" title="Edit circuit" back="/library"><Status loading /></Screen>
  const c = circuit.data
  const entry = library.data?.find((l) => l.kind === 'circuit' && l.id === editId)
  const mine = !!c && c.owner.kind === 'user' && c.owner.id === me.data?.id
  if (!c || (!mine && !entry)) {
    return (
      <Screen name="circuit-new" title="Can’t edit this" back="/library">
        <p className="muted">This circuit isn’t in your library any more.</p>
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
  const [picking, setPicking] = useState(false)
  const [nextKey, setNextKey] = useState((circuit?.steps.length ?? 0) + 1)
  const [error, setError] = useState<string | null>(null)

  const owners = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  const whose = (it: ItemDoc) => (it.owner.id === me.data?.id ? 'Yours' : owners.get(it.owner.id) ?? '')
  const items = (library.data ?? []).flatMap((l) => (l.item ? [l.item] : []))
  const total = totalSeconds(steps)

  const add = (item: WithId<ItemDoc>) => {
    if (steps.length >= MAX_STEPS) return
    setSteps((s) => [...s, { key: nextKey, itemId: item.id, item, seconds: stepSeconds(item) }])
    setNextKey((k) => k + 1)
    setPicking(false)
  }
  const move = (i: number, by: -1 | 1) => setSteps((s) => {
    const j = i + by
    if (j < 0 || j >= s.length) return s
    const next = [...s]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const nudge = (i: number, by: number) => setSteps((s) => s.map((x, k) => (k === i
    ? { ...x, seconds: Math.min(STEP_MAX_SEC, Math.max(STEP_MIN_SEC, x.seconds + by)) }
    : x)))
  const remove = (i: number) => setSteps((s) => s.filter((_, k) => k !== i))
  const commitTag = (raw = tagDraft) => {
    setTags((t) => addTag(t, raw).tags)
    setTagDraft('')
  }

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError('Give it a name first.')
    if (steps.length === 0) return setError('Add at least one step from your library.')
    const allTags = tagDraft.trim() ? addTag(tags, tagDraft).tags : tags
    const input = { name: name.trim(), published: circuit?.published ?? true, steps: steps.map((s) => ({ itemId: s.itemId, seconds: s.seconds })) }
    try {
      if (circuit && !mine) {
        // Someone else's: only tags changed keeps theirs; anything else is my own copy in its place.
        const same = input.name === circuit.name && JSON.stringify(input.steps) === JSON.stringify(circuit.steps)
        const entryTags = same ? entryTagsFor([], allTags) : null
        if (entryTags) {
          await saveToLibrary.mutateAsync({ kind: 'circuit', id: circuit.id, tags: entryTags })
        } else {
          const copy = await saveCircuit.mutateAsync({ input: { ...input, published: true } })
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
    <Screen name="circuit-new" title={circuit ? 'Edit circuit' : 'New circuit'} back="/library">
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
        <h2 className="label" style={{ color: 'var(--chalk)' }}>Steps, in order</h2>
        <span className="circuit-total" data-testid="circuit-total" aria-live="polite">{lengthLabel(total)} total</span>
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
            onNudge={(by) => nudge(i, by)}
          />
        ))}
      </ol>

      {picking ? (
        <section className="card stack" style={{ gap: 4 }} aria-labelledby="pick-title">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 id="pick-title" className="label" style={{ color: 'var(--chalk)' }}>Add from my library</h2>
            <button type="button" className="btn" onClick={() => setPicking(false)}>Close</button>
          </div>
          <Status loading={library.isPending} error={library.error} />
          {library.data && items.length === 0 && (
            <p className="muted" data-testid="circuit-empty">Nothing to add yet. <Link to="/library/add?for=train" className="inline-link">Add a drill or video</Link> first.</p>
          )}
          <ul className="list" data-testid="circuit-candidates">
            {items.map((it) => (
              <li key={it.id}>
                <button type="button" className="pick-item" onClick={() => add(it)}>
                  <span className="stack grow" style={{ gap: 0 }}>
                    <b>{it.title}</b>
                    <span className="muted step-meta">{TYPE_LABEL[it.type]}{whose(it) ? ` · ${whose(it)}` : ''}</span>
                  </span>
                  <span className="muted">{clock(stepSeconds(it))}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <button type="button" className="add-step" onClick={() => setPicking(true)} disabled={steps.length >= MAX_STEPS}>
          + Add from my library
        </button>
      )}

      <div className="field">
        <label htmlFor="circuit-tag" className="label" style={{ color: 'var(--chalk)' }}>Tags ({tags.length}/{MAX_TAGS})</label>
        {tags.length > 0 && (
          <ul className="circuit-tags" aria-label="Chosen tags" data-testid="circuit-tags">
            {tags.map((t) => (
              <li key={t}>
                <button type="button" className="lib-tag" aria-label={`Remove tag ${t}`} onClick={() => setTags((x) => removeTag(x, t))}>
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
        {busy ? 'Saving…' : circuit ? 'Save changes' : 'Save circuit'}
      </button>
    </Screen>
  )
}

function StepRow({ step, n, last, whose, onRemove, onMove, onNudge }: {
  step: Draft; n: number; last: boolean; whose: (it: ItemDoc) => string
  onRemove: () => void; onMove: (by: -1 | 1) => void; onNudge: (by: number) => void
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
          {item && <span className="muted step-meta">{TYPE_LABEL[item.type]}{whose(item) ? ` · ${whose(item)}` : ''}</span>}
        </span>
        <button type="button" className="icon-btn" aria-label={`Remove ${title}`} onClick={onRemove}>✕</button>
      </div>
      <div className="row step-controls">
        <button type="button" className="icon-btn" aria-label={`Move ${title} up`} disabled={n === 1} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="icon-btn" aria-label={`Move ${title} down`} disabled={last} onClick={() => onMove(1)}>↓</button>
        <span className="grow" />
        <button type="button" className="icon-btn" aria-label={`${NUDGE} seconds less for ${title}`} onClick={() => onNudge(-NUDGE)}>−</button>
        <span className="step-len" data-testid={`step-${n}-len`}>{clock(step.seconds)}</span>
        <button type="button" className="icon-btn" aria-label={`${NUDGE} seconds more for ${title}`} onClick={() => onNudge(NUDGE)}>+</button>
      </div>
    </li>
  )
}
