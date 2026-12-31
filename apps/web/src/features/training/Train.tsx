import { Link } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { useCircuitDrillsInLibrary, useLibrary, useMySessions } from '../../data/hooks.ts'
import { practiceOnly } from '../library/filter.ts'
import { track } from '../../analytics/activity.ts'
import { useTutorialPending, useTutorialWelcome } from './tutorial.ts'
import { TutorialWelcome } from './TutorialWelcome.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import './training.css'

/**
 * S15. Train: three ways to practice. Smart training first (say what you want
 * to train, or Decide for me: SmartTraining.tsx), Quick practice (a drill made
 * up on the spot: you type its objective in the player, and save it or just
 * log it at the end), or a saved collection or drill (Practice, showing
 * collections first).
 * Library and History are tabs of their own. Training is its own thing:
 * nothing here touches your studio. Everything is a suggestion: nothing is
 * due, owed or missed.
 */
export function Train() {
  useCircuitDrillsInLibrary()
  const tutorial = useTutorialPending()
  const welcome = useTutorialWelcome(tutorial)
  const library = useLibrary()
  const sessions = useMySessions()
  // Loaded: whether there's a tutorial hint is known (tests wait on it).
  const ready = !!library.data && !!sessions.data
  const entries = practiceOnly(library.data ?? [])
  const collections = entries.filter((e) => e.circuit).length
  return (
    <Screen name="train" title="Train">
      {welcome.open && <TutorialWelcome onClose={welcome.close} />}
      {tutorial && <b className="train-tutorial tutorial-text" data-testid="tutorial-hint">Tap Saved training to start your tutorial.</b>}
      <section className="train-ways" aria-label="Ways to practice" data-testid="part-practice" data-ready={ready ? 'yes' : undefined}>
        <Link to="/train/smart" className="train-way" data-testid="way-smart">
          <h2><Icon name="brain" size={28} />Smart training</h2>
          <p data-testid="smart-drills">Say what you want to work on, or let us decide.</p>
        </Link>
        <Link to="/train/play?quick=1" className="train-way" data-testid="start-practice" onClick={() => track('practice_start', { drills: 1, circuits: 0 })}>
          <h2><Icon name="bolt" size={28} />Quick training</h2>
          <p>Type an objective and go; save for later when you’re done.</p>
        </Link>
        <Link
          // Collections first (drills a tap away), unless you only have drills; nothing saved yet: add one.
          to={library.data && entries.length === 0 ? '/library/add?for=train' : collections ? '/train/practice?show=collections' : '/train/practice'}
          className={`train-way${tutorial ? ' tutorial-glow' : ''}`}
          data-testid="way-saved"
        >
          <h2><Icon name="book" size={28} />Saved training</h2>
          <p>Choose a saved collection or drill from your library.</p>
          {library.data && entries.length === 0 && <span className="train-way-note">Add a drill first</span>}
        </Link>
      </section>
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

