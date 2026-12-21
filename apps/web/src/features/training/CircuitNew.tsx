import { useGoBack } from '../../ui/back.ts'
import type { ItemDoc, WithId } from '@8bit/shared'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAddToSmartDrills, useFriends, useLibrary, useMe, useSaveCircuit, useSaveToLibrary } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { clock, lengthLabel, STEP_MAX_SEC, STEP_MIN_SEC, stepSeconds, totalSeconds } from './plan.ts'
import './training.css'

interface Draft {
  key: number
  item: WithId<ItemDoc>
  seconds: number
}

const TYPE_LABEL: Record<ItemDoc['type'], string> = { video: 'Video', song: 'Song', playlist: 'Playlist', note: 'Note', drill: 'Drill' }
const NUDGE = 15
const MAX_STEPS = 30

/**
 * S21. Build a circuit: steps from your library in order, each with its own
 * length; the total is always the sum. Add it to smart drills so each of its
 * steps (drills, notes, videos alike) comes back on its own. Training is its
 * own thing, so there is no studio switch here: like your drills, friends can
 * find your circuits in your studio.
 */
export function CircuitNew() {
  const goBack = useGoBack('/train/circuits')
  const me = useMe()
  const library = useLibrary()
  const friends = useFriends()
  const saveCircuit = useSaveCircuit()
  const saveToLibrary = useSaveToLibrary()
  const addSmart = useAddToSmartDrills()
  const [name, setName] = useState('')
  const [steps, setSteps] = useState<Draft[]>([])
  const [picking, setPicking] = useState(false)
  const [smart, setSmart] = useState(false)
  const [nextKey, setNextKey] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const owners = new Map<string, string>((friends.data ?? []).map((f) => [f.id, f.displayName]))
  const whose = (it: ItemDoc) => (it.owner.id === me.data?.id ? 'Yours' : owners.get(it.owner.id) ?? '')
  const items = (library.data ?? []).flatMap((l) => (l.item ? [l.item] : []))
  const total = totalSeconds(steps)

  const add = (item: WithId<ItemDoc>) => {
    if (steps.length >= MAX_STEPS) return
    setSteps((s) => [...s, { key: nextKey, item, seconds: stepSeconds(item) }])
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

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError('Give it a name first.')
    if (steps.length === 0) return setError('Add at least one step from your library.')
    try {
      const c = await saveCircuit.mutateAsync({
        input: { name: name.trim(), published: true, steps: steps.map((s) => ({ itemId: s.item.id, seconds: s.seconds })) },
      })
      // Yours shows in your library and on the Train picker; with smart drills on, every step joins the queue too.
      await saveToLibrary.mutateAsync({ kind: 'circuit', id: c.id })
      if (smart) for (const id of new Set(steps.map((s) => s.item.id))) await addSmart.mutateAsync(id)
      // Back where you started it (the circuit list or your library).
      goBack()
    } catch {
      setError('We couldn’t save it just now. Try again in a moment.')
    }
  }
  const busy = saveCircuit.isPending || saveToLibrary.isPending || addSmart.isPending

  return (
    <Screen name="circuit-new" title="New circuit" back="/train">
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
          <li key={s.key} className="step-row" data-testid={`step-${i + 1}`}>
            <div className="row" style={{ gap: 10 }}>
              <span className="step-n" aria-hidden="true">{i + 1}</span>
              <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
                <b className="step-title">{s.item.title}</b>
                <span className="muted step-meta">{TYPE_LABEL[s.item.type]}{whose(s.item) ? ` · ${whose(s.item)}` : ''}</span>
              </span>
              <button type="button" className="icon-btn" aria-label={`Remove ${s.item.title}`} onClick={() => remove(i)}>✕</button>
            </div>
            <div className="row step-controls">
              <button type="button" className="icon-btn" aria-label={`Move ${s.item.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="icon-btn" aria-label={`Move ${s.item.title} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>↓</button>
              <span className="grow" />
              <button type="button" className="icon-btn" aria-label={`${NUDGE} seconds less for ${s.item.title}`} onClick={() => nudge(i, -NUDGE)}>−</button>
              <span className="step-len" data-testid={`step-${i + 1}-len`}>{clock(s.seconds)}</span>
              <button type="button" className="icon-btn" aria-label={`${NUDGE} seconds more for ${s.item.title}`} onClick={() => nudge(i, NUDGE)}>+</button>
            </div>
          </li>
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

      <div className="card tr-switches">
        <Switch label="Add to smart drills" hint="Each step comes back based on how it feels" on={smart} onChange={setSmart} />
      </div>

      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="grow" />
      <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={busy || !name.trim() || steps.length === 0}>
        {busy ? 'Saving…' : 'Save circuit'}
      </button>
    </Screen>
  )
}

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row tr-switch-row">
      <span className="stack grow" style={{ gap: 0 }}>
        <b>{label}</b>
        <span className="muted step-meta">{hint}</span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="tr-switch" onClick={() => onChange(!on)}>
        <span />
      </button>
    </div>
  )
}
