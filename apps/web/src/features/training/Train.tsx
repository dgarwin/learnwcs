import { Link } from 'react-router'
import { useCircuitDrillsInLibrary, useLibrary, useMySessions } from '../../data/hooks.ts'
import { practiceOnly, titleOf } from '../library/filter.ts'
import { suggestions } from '../library/assess.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { track } from '../../analytics/activity.ts'
import { useTutorialPending } from './tutorial.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import './training.css'

/**
 * S15. Train: three ways to practice. Quick practice (pick anything), a
 * Saved collection (Practice showing just collections), or a Smart
 * collection (the three drills most due, played straight away). Or log what
 * you already did. Library and History are tabs of their own. Training is its own thing:
 * nothing here touches your studio. Everything is a suggestion: nothing is
 * due, owed or missed.
 */
export function Train() {
  useCircuitDrillsInLibrary()
  const tutorial = useTutorialPending()
  const library = useLibrary()
  const sessions = useMySessions()
  // Loaded: whether there's a tutorial hint is known (tests wait on it).
  const ready = !!library.data && !!sessions.data
  const rated = useRecents()
  const entries = practiceOnly(library.data ?? [])
  const collections = entries.filter((e) => e.circuit).length
  // Smart collection: the three drills most due, by the same spaced-practice ranking as Practice's Suggested.
  const drills = entries.filter((e) => e.item)
  const smart = ready ? suggestions(drills, rated).map((id) => drills.find((d) => d.id === id)!) : []
  const smartMix = encodeMix(smart.map((d) => ({ kind: 'item', id: d.id, seconds: stepSeconds(d.item) })))
  return (
    <Screen name="train" title="Train">
      <section className="train-part train-part-practice" aria-labelledby="part-practice" data-testid="part-practice" data-ready={ready ? 'yes' : undefined}>
        <span className="row train-part-head">
          <Icon name="play" size={20} />
          <h2 id="part-practice" className="grow">Practice</h2>
          <Link to="/train/play?mode=log" className="train-log" data-testid="way-log">Log it</Link>
        </span>
        {tutorial && <b className="train-part-meta train-tutorial" data-testid="tutorial-hint">Tap Quick practice for your tutorial.</b>}
        <div className="train-ways">
          <Link to="/train/practice" className={`train-way train-way-main${tutorial ? ' tutorial-glow' : ''}`} data-testid="start-practice">
            <b>Quick practice</b>
            <span>Pick any drills and collections</span>
          </Link>
          <Link to="/train/practice?show=collections" className="train-way" data-testid="way-saved">
            <b>Saved collection</b>
            <span>{library.data ? (collections > 1 ? `Pick one of your ${collections} collections` : collections ? 'Play your collection' : 'Make one in your Library') : '…'}</span>
          </Link>
          {smart.length > 0 ? (
            <Link to={`/train/play?mix=${encodeURIComponent(smartMix)}`} className="train-way" data-testid="way-smart" onClick={() => track('practice_start', { drills: smart.length, circuits: 0 })}>
              <b>Smart collection</b>
              <span data-testid="smart-drills">{smart.map(titleOf).join(' · ')}</span>
            </Link>
          ) : (
            <span className="train-way is-off" data-testid="way-smart" aria-disabled="true">
              <b>Smart collection</b>
              <span>{ready ? 'Add a drill to your library first' : '…'}</span>
            </span>
          )}
        </div>
      </section>
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

