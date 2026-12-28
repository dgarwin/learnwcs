import { Link } from 'react-router'
import { useCircuitDrillsInLibrary, useLibrary, useMySessions } from '../../data/hooks.ts'
import { useTutorialPending } from './tutorial.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import './training.css'

/**
 * S15. Train: Practice (pick drills and collections, and go; or log what
 * you already did). Library and History are tabs of their own. Training is its own thing:
 * nothing here touches your studio. Everything is a suggestion: nothing is
 * due, owed or missed.
 */
export function Train() {
  useCircuitDrillsInLibrary()
  const tutorial = useTutorialPending()
  // Loaded: whether there's a tutorial hint is known (tests wait on it).
  const library = useLibrary()
  const sessions = useMySessions()
  const ready = !!library.data && !!sessions.data
  return (
    <Screen name="train" title="Train">
      <section className="train-part train-part-practice" aria-labelledby="part-practice" data-testid="part-practice" data-ready={ready ? 'yes' : undefined}>
        <span className="row train-part-head">
          <Icon name="play" size={20} />
          <h2 id="part-practice" className="grow">Practice</h2>
        </span>
        {tutorial
          ? <b className="train-part-meta train-tutorial" data-testid="tutorial-hint">Click Start practice for your tutorial.</b>
          : <span className="muted train-part-meta">Pick drills and collections, and go.</span>}
        <span className="row train-part-actions">
          <Link to="/train/practice" className={`btn btn-primary grow${tutorial ? ' tutorial-glow' : ''}`} data-testid="start-practice">Start practice</Link>
          <Link to="/train/play?mode=log" className="btn" data-testid="way-log">Log it</Link>
        </span>
      </section>
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

