import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { Screen } from '../../ui/Screen.tsx'
import { PICKS_MAX, PICKS_MIN, useSmartPrefs } from '../training/smartPrefs.ts'

/** Settings > Smart practice: how many drills it ticks. */
export function SmartSettings() {
  const [prefs, set] = useSmartPrefs()
  const id = useId()
  // From Smart practice's gear: back goes there.
  const [q] = useSearchParams()
  return (
    <Screen name="settings-smart" title="Smart practice" back={q.get('from') === 'smart' ? '/train/smart' : '/settings'}>
      <section className="card stack" style={{ gap: 16 }}>
        <label className="stack" style={{ gap: 4 }} htmlFor={`${id}-picks`}>
          <b>Drills to start with</b>
          <small className="muted">How many of the best fits are ticked for you. One more from your library, and one new drill, are listed to swap in.</small>
          <select id={`${id}-picks`} className="input" value={prefs.picks} onChange={(e) => set({ picks: Number(e.target.value) })} data-testid="smart-pref-picks">
            {Array.from({ length: PICKS_MAX - PICKS_MIN + 1 }, (_, i) => PICKS_MIN + i).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </section>
    </Screen>
  )
}
