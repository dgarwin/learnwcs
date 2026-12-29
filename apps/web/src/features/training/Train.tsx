import { Link } from 'react-router'
import { useCircuitDrillsInLibrary, useLibrary, useMySessions } from '../../data/hooks.ts'
import { practiceOnly, titleOf } from '../library/filter.ts'
import { suggestions } from '../library/assess.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { track } from '../../analytics/activity.ts'
import { useTutorialPending } from './tutorial.ts'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import './training.css'

/**
 * S15. Train: three ways to practice. Quick practice (a drill made up on
 * the spot: you type its objective in the player, and save it or just log
 * it at the end), a
 * saved collection or drill (Practice, showing collections first), or a Smart
 * collection (the three drills most due, played straight away).
 * Library and History are tabs of their own. Training is its own thing:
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
  const smartNames = smart.map(titleOf)
  const smartList = smartNames.length > 1 ? `${smartNames.slice(0, -1).join(', ')} and ${smartNames.at(-1)}` : smartNames[0]
  return (
    <Screen name="train" title="Train">
      {tutorial && <b className="train-tutorial" data-testid="tutorial-hint">Tap Start, under Saved collection or drill, for your tutorial.</b>}
      <section className="train-ways" aria-label="Ways to practice" data-testid="part-practice" data-ready={ready ? 'yes' : undefined}>
        <section className="train-way" aria-labelledby="way-quick-h" data-testid="way-quick">
          <h2 id="way-quick-h">Quick practice</h2>
          <p>Type an objective and go; save it as a drill afterwards if you like.</p>
          <Link to="/train/play?quick=1" className="btn btn-primary btn-block" data-testid="start-practice" onClick={() => track('practice_start', { drills: 1, circuits: 0 })}>Start</Link>
        </section>
        <section className={`train-way${tutorial ? ' tutorial-glow' : ''}`} aria-labelledby="way-saved-h">
          <h2 id="way-saved-h">Saved collection or drill</h2>
          <p>Choose a saved collection or drill from your library, and play it.</p>
          {library.data && entries.length === 0
            ? <Link to="/library/add?for=train" className="btn btn-primary btn-block" data-testid="way-saved">Add a drill</Link>
            // Collections first (drills a tap away), unless you only have drills.
            : <Link to={collections ? '/train/practice?show=collections' : '/train/practice'} className="btn btn-primary btn-block" data-testid="way-saved">Start</Link>}
        </section>
        <section className="train-way" aria-labelledby="way-smart-h">
          <h2 id="way-smart-h">Smart collection</h2>
          <p data-testid="smart-drills">
            {smart.length > 0
              ? `The ${smart.length === 1 ? 'drill' : `${smart.length} drills`} you’re most due to practice: ${smartList}.`
              : ready ? 'Three drills picked for you, once you have some in your library.' : '…'}
          </p>
          {smart.length > 0
            ? <Link to={`/train/play?mix=${encodeURIComponent(smartMix)}`} className="btn btn-primary btn-block" data-testid="way-smart" onClick={() => track('practice_start', { drills: smart.length, circuits: 0 })}>Start</Link>
            : <Link to="/library/add?for=train" className="btn btn-primary btn-block" data-testid="way-smart">Add a drill</Link>}
        </section>
      </section>
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

