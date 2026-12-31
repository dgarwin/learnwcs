import { useId } from 'react'
import { useSearchParams } from 'react-router'
import type { Assessment } from '@8bit/shared'
import { Screen } from '../../ui/Screen.tsx'
import { DISCOVER_MAX, DISCOVER_MIN, LIBRARY_MAX, LIBRARY_MIN, useSmartPrefs, type SmartAge } from '../training/smartPrefs.ts'

const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i)
const DIFFICULTY: { v: Assessment; label: string }[] = [
  { v: 'easy', label: 'Easy' },
  { v: 'right', label: 'Just right' },
  { v: 'hard', label: 'Hard' },
]
const AGE: { v: SmartAge; label: string }[] = [
  { v: 'month', label: 'Done this month' },
  { v: 'older', label: 'Not done this month' },
]

/** Settings > Smart practice: how many drills it lists from each place, and which come first. */
export function SmartSettings() {
  const [prefs, set] = useSmartPrefs()
  const id = useId()
  // From Smart practice's gear: back goes there.
  const [q] = useSearchParams()
  const field = (key: string, label: string, el: React.ReactNode) => (
    <label className="stack" style={{ gap: 4 }} htmlFor={`${id}-${key}`}>
      <b>{label}</b>
      {el}
    </label>
  )
  return (
    <Screen name="settings-smart" title="Smart practice" back={q.get('from') === 'smart' ? '/train/smart' : '/settings'}>
      <section className="card stack" style={{ gap: 16 }}>
        {field('library', 'Library drills to show', (
          <select id={`${id}-library`} className="input" value={prefs.library} onChange={(e) => set({ library: Number(e.target.value) })} data-testid="smart-pref-library">
            {range(LIBRARY_MIN, LIBRARY_MAX).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        ))}
        {field('discover', 'Discover drills to show', (
          <select id={`${id}-discover`} className="input" value={prefs.discover} onChange={(e) => set({ discover: Number(e.target.value) })} data-testid="smart-pref-discover">
            {range(DISCOVER_MIN, DISCOVER_MAX).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        ))}
        {field('difficulty', 'Preferred difficulty', (
          <select id={`${id}-difficulty`} className="input" value={prefs.difficulty} onChange={(e) => set({ difficulty: e.target.value as Assessment })} data-testid="smart-pref-difficulty">
            {DIFFICULTY.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}
          </select>
        ))}
        {field('age', 'Preferred age', (
          <select id={`${id}-age`} className="input" value={prefs.age} onChange={(e) => set({ age: e.target.value as SmartAge })} data-testid="smart-pref-age">
            {AGE.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
          </select>
        ))}
      </section>
    </Screen>
  )
}
