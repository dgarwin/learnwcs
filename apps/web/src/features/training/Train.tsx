import { Link } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { useCircuitDrillsInLibrary, useLibrary, useMySessions } from '../../data/hooks.ts'
import { practiceOnly } from '../library/filter.ts'
import { smartDrills } from '../library/assess.ts'
import { useSmartPrefer } from './smartPrefer.ts'
import { useRecents } from '../library/useRecents.ts'
import { encodeMix, stepSeconds } from './plan.ts'
import { track } from '../../analytics/activity.ts'
import { useTutorialPending, useTutorialWelcome } from './tutorial.ts'
import { TutorialWelcome } from './TutorialWelcome.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import './training.css'

/**
 * S15. Train: three ways to practice. Quick practice (a drill made up on
 * the spot: you type its objective in the player, and save it or just log
 * it at the end), a
 * saved collection or drill (Practice, showing collections first), or a Smart
 * collection (three drills by difficulty and recency, played straight away).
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
  const rated = useRecents()
  const entries = practiceOnly(library.data ?? [])
  const collections = entries.filter((e) => e.circuit).length
  // Smart collection: the three drills most due, by the same spaced-practice ranking as Practice's Suggested.
  const drills = entries.filter((e) => e.item)
  // Smart collection: three drills by difficulty and recency, leaning the way Settings says.
  const prefer = useSmartPrefer()
  const smart = ready ? smartDrills(drills, rated, prefer).map((id) => drills.find((d) => d.id === id)!) : []
  const smartMix = encodeMix(smart.map((d) => ({ kind: 'item', id: d.id, seconds: stepSeconds(d.item) })))
  return (
    <Screen name="train" title="Train">
      {welcome.open && <TutorialWelcome onClose={welcome.close} />}
      {tutorial && <b className="train-tutorial tutorial-text" data-testid="tutorial-hint">Tap Saved collection or drill to start your tutorial.</b>}
      <section className="train-ways" aria-label="Ways to practice" data-testid="part-practice" data-ready={ready ? 'yes' : undefined}>
        <Link to="/train/play?quick=1" className="train-way" data-testid="start-practice" onClick={() => track('practice_start', { drills: 1, circuits: 0 })}>
          <h2><Icon name="bolt" size={28} />Quick practice</h2>
          <p>Type an objective and go; save for later when you’re done.</p>
        </Link>
        <Link
          // Collections first (drills a tap away), unless you only have drills; nothing saved yet: add one.
          to={library.data && entries.length === 0 ? '/library/add?for=train' : collections ? '/train/practice?show=collections' : '/train/practice'}
          className={`train-way${tutorial ? ' tutorial-glow' : ''}`}
          data-testid="way-saved"
        >
          <h2><Icon name="book" size={28} />Saved collection or drill</h2>
          <p>Choose a saved collection or drill from your library.</p>
          {library.data && entries.length === 0 && <span className="train-way-note">Add a drill first</span>}
        </Link>
        <Link
          to={smart.length > 0 ? `/train/play?mix=${encodeURIComponent(smartMix)}` : '/library/add?for=train'}
          className="train-way"
          data-testid="way-smart"
          onClick={smart.length > 0 ? () => track('practice_start', { drills: smart.length, circuits: 0 }) : undefined}
        >
          <h2><Icon name="brain" size={28} />Smart collection</h2>
          <p data-testid="smart-drills">We pick from your saved drills for good challenge.</p>
          {smart.length === 0 && <span className="train-way-note">Add a drill first</span>}
        </Link>
      </section>
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

