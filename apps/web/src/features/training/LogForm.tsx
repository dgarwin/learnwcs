import { useState } from 'react'
import { useLibrary } from '../../data/hooks.ts'
import { practiceOnly, titleOf } from '../library/filter.ts'
import { Screen } from '../../ui/Screen.tsx'

type Source = 'circuit' | 'library' | 'other'

const SOURCES: { id: Source; label: string }[] = [
  { id: 'circuit', label: 'Collection' },
  { id: 'library', label: 'Library' },
  { id: 'other', label: 'Other' },
]

export interface LoggedPractice {
  minutes: number
  items: string[]
  note?: string
}

/**
 * Logging practice you already did, at a social, in class or in the kitchen:
 * what you worked on (one of your circuits, something in your library, or a
 * few words of your own) and for how long.
 */
export function LogForm({ initialMinutes, back, onLog }: { initialMinutes: number; back: () => void; onLog: (p: LoggedPractice) => void }) {
  const library = useLibrary()
  const entries = practiceOnly(library.data ?? [])
  const circuits = entries.filter((e) => e.circuit)
  const things = entries.filter((e) => e.item)
  const [chosenSource, setSource] = useState<Source | null>(null)
  // Start where there is something to pick: your circuits, else your library, else your own words.
  const source: Source = chosenSource ?? (circuits.length ? 'circuit' : things.length ? 'library' : 'other')
  const [picked, setPicked] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [minutes, setMinutes] = useState(Math.max(1, initialMinutes))

  const list = source === 'circuit' ? circuits : source === 'library' ? things : []
  const chosen = list.find((e) => e.id === picked)
  const items = chosen?.circuit ? [...new Set(chosen.circuit.steps.map((s) => s.itemId))] : chosen?.item ? [chosen.item.id] : []
  const words = source === 'other' ? note.trim() : chosen ? titleOf(chosen) : ''
  const ready = source === 'other' ? words.length > 0 : !!chosen

  return (
    <Screen name="train-play" title="Log practice" back={back}>
      <div className="chip-row" role="group" aria-label="What did you practice?" data-testid="log-source">
        {SOURCES.map((s) => (
          <button key={s.id} type="button" className="chip" aria-pressed={source === s.id} onClick={() => { setSource(s.id); setPicked(null) }}>
            {s.label}
          </button>
        ))}
      </div>

      {source === 'other' ? (
        <label className="field">
          <span className="label">What did you work on?</span>
          <input className="input" value={note} maxLength={140} placeholder="Social at Bop Night, anchors in the kitchen…" onChange={(e) => setNote(e.target.value)} data-testid="log-note" />
        </label>
      ) : list.length === 0 ? (
        <p className="muted" data-testid="log-empty">
          {source === 'circuit' ? 'No collections yet. Pick “Other”, or save a collection first.' : 'Nothing in your library to practice yet. Pick “Other”.'}
        </p>
      ) : (
        <div className="list log-pick" role="radiogroup" aria-label={source === 'circuit' ? 'Your collections' : 'Your library'} data-testid="log-list">
          {list.map((e) => (
            <button key={e.id} type="button" role="radio" aria-checked={picked === e.id} className="list-row log-option" onClick={() => setPicked(e.id)}>
              <span className="grow">{titleOf(e)}</span>
              {picked === e.id && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}

      <div className="row log-minutes-row">
        <span className="label grow">For how long?</span>
        <button type="button" className="btn" aria-label="One minute less" onClick={() => setMinutes((m) => Math.max(1, m - 1))}>−</button>
        <b className="log-minutes" data-testid="log-minutes">{minutes} min</b>
        <button type="button" className="btn" aria-label="One minute more" onClick={() => setMinutes((m) => Math.min(120, m + 1))}>+</button>
        <button type="button" className="btn" onClick={() => setMinutes((m) => Math.min(120, m + 5))}>+5</button>
      </div>
      <p className="muted log-help">Practice anywhere counts the same as practice here.</p>
      <div className="grow" />
      <button
        type="button"
        className="btn btn-primary btn-block"
        disabled={!ready}
        onClick={() => onLog({ minutes, items, ...(words ? { note: words.slice(0, 140) } : {}) })}
        data-testid="log-submit"
      >
        Log {minutes} {minutes === 1 ? 'minute' : 'minutes'}
      </button>
    </Screen>
  )
}
