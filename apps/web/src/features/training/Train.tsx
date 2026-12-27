import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useCircuitDrillsInLibrary, useLibrary, useMe, useMyStats } from '../../data/hooks.ts'
import { kindCounts, practiceOnly } from '../library/filter.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { practiceCheer } from './practiceCheer.ts'
import { useTutorialPending } from './tutorial.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { SaveProgressCard } from '../settings/SaveProgressCard.tsx'
import { calendar, monthStats, plural } from '../ranks/progress.ts'
import { useDrillCounts } from '../ranks/useSessions.ts'
import { useToday } from '../ranks/useToday.ts'
import '../ranks/ranks.css'
import './training.css'

/**
 * S15. Train, in two parts: Practice (pick drills and circuits,
 * and go; or log what you already did) and Library (your drills and circuits,
 * to add to and change). My practice sits below. Training is its own thing:
 * nothing here touches your studio. Everything is a suggestion: nothing is
 * due, owed or missed.
 */
export function Train() {
  const library = useLibrary()
  useCircuitDrillsInLibrary()
  const tutorial = useTutorialPending()
  const counts = kindCounts(practiceOnly(library.data ?? []))
  const drills = counts.drill
  const summary = library.data
    ? drills + counts.circuit > 0 ? `${plural(drills, 'drill')} · ${plural(counts.circuit, 'collection')}` : 'Nothing yet: add a drill to start'
    : '…'
  return (
    <Screen name="train" title="Train">
      <section className="train-part train-part-practice" aria-labelledby="part-practice" data-testid="part-practice">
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
      <section className="train-part" aria-labelledby="part-library" data-testid="part-library">
        <Link to="/library" className="row train-part-head train-part-link" data-testid="open-library">
          <Icon name="list" size={20} />
          <h2 id="part-library" className="grow">Library</h2>
          <span aria-hidden="true" className="pick-len">Open ›</span>
        </Link>
        <span className="muted train-part-meta" data-testid="library-summary">{summary}</span>
        <span className="row train-part-actions">
          <Link to="/library/add?for=train" className="btn grow" data-testid="add-drill">+ Add drill</Link>
          <Link to="/circuits/new" className="btn grow" data-testid="add-circuit">+ Add collection</Link>
        </span>
      </section>
      <BoardCard />
      <SaveProgressCard testid="train-save" className="is-last" />
    </Screen>
  )
}

const MONTH_NAME = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })

/** Your own practice: a cheer, a star for each day danced this month, and the numbers. Ranks opens from it. */
function BoardCard() {
  const progress = useMyStats()
  const me = useMe()
  const day = useToday()
  const days = progress.data?.days ?? {}
  const drills = useDrillCounts()
  const week = progress.data ? calendar(days, day, 4, drills).at(-1) : undefined
  const month = monthStats(days, day, drills)
  const monthName = MONTH_NAME.format(new Date(`${day}T12:00:00Z`))
  const [y, m, today] = day.split('-').map(Number)
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const danced = Array.from({ length }, (_, i) => {
    const key = `${day.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
    return { n: i + 1, done: key <= day && scoring.dayCounts(days[key]), ahead: i + 1 > today }
  })
  const any = month.days > 0
  return (
    <Link to="/ranks" className={any ? 'train-board train-board-lit' : 'train-board'} data-testid="train-board">
      <span className="row train-board-head">
        <Icon name="ranks" size={20} />
        <b className="grow">My practice</b>
        <span aria-hidden="true" className="pick-len">History ›</span>
      </span>
      <span className="row train-cheer">
        {me.data && <span className="train-cheer-dancer"><MovingSprite look={me.data.sprite} move={any ? me.data.move : undefined} size={2} /></span>}
        <span className="grow train-cheer-text" data-testid="train-cheer">{practiceCheer(month.days, monthName)}</span>
      </span>
      <span className="train-stars" role="img" aria-label={`${month.days} of ${length} days in ${monthName} danced`} data-testid="train-stars">
        {danced.map((d) => (
          <span key={d.n} className={d.done ? 'train-star train-star-on' : d.ahead ? 'train-star train-star-ahead' : 'train-star'} data-on={d.done ? '1' : undefined} />
        ))}
      </span>
      <span className="rk-stats train-stats" data-testid="train-stats">
        <span className="rk-stat"><b>{month.days}</b><span>days danced</span></span>
        <span className="rk-stat"><b>{month.drills}</b><span>{month.drills === 1 ? 'drill' : 'drills'}</span></span>
        <span className="rk-stat"><b>{week?.drills ?? 0}</b><span>{week?.drills === 1 ? 'drill' : 'drills'} this week</span></span>
      </span>
    </Link>
  )
}
