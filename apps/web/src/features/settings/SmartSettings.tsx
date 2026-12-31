import { useId } from 'react'
import { Screen } from '../../ui/Screen.tsx'
import { PICKS_MAX, PICKS_MIN, useSmartPrefs, type SmartFrom } from '../training/smartPrefs.ts'

const FROM: { v: SmartFrom; label: string }[] = [
  { v: 'ask', label: 'Ask each time' },
  { v: 'library', label: 'My library' },
  { v: 'discover', label: 'New drills' },
]

/** Settings > Smart practice: how many drills it ticks, and where they come from. */
export function SmartSettings() {
  const [prefs, set] = useSmartPrefs()
  const id = useId()
  return (
    <Screen name="settings-smart" title="Smart practice" back="/settings">
      <section className="card stack" style={{ gap: 16 }}>
        <label className="stack" style={{ gap: 4 }} htmlFor={`${id}-picks`}>
          <b>Drills to start with</b>
          <small className="muted">How many of the best fits are ticked for you.</small>
          <select id={`${id}-picks`} className="input" value={prefs.picks} onChange={(e) => set({ picks: Number(e.target.value) })} data-testid="smart-pref-picks">
            {Array.from({ length: PICKS_MAX - PICKS_MIN + 1 }, (_, i) => PICKS_MIN + i).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="stack" style={{ gap: 4 }} htmlFor={`${id}-from`}>
          <b>Drills from</b>
          <small className="muted">Where Smart practice looks for drills.</small>
          <select id={`${id}-from`} className="input" value={prefs.from} onChange={(e) => set({ from: e.target.value as SmartFrom })} data-testid="smart-pref-from">
            {FROM.map((f) => <option key={f.v} value={f.v}>{f.label}</option>)}
          </select>
        </label>
      </section>
    </Screen>
  )
}
