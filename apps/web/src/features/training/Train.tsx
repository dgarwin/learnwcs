import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useMe, useMyStats } from '../../data/hooks.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { practiceCheer } from './practiceCheer.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { calendar, monthStats } from '../ranks/progress.ts'
import { useToday } from '../ranks/useToday.ts'
import '../ranks/ranks.css'
import './training.css'

/**
 * S15. Train: four ways in (a smart circuit, a circuit, drills à la carte
 * from your library, or logging what you already did), each opening its own
 * choices, and the friends podium below. Everything is a suggestion: nothing
 * is due, owed or missed.
 */
export function Train() {
  return (
    <Screen name="train" title="Train" action={<ShareAction to="/share/board?board=me" label="Share my practice" />}>
      <p className="train-lede" data-testid="train-lede">Train West Coast Swing now! Pick one below to start a guided practice.</p>
      <nav className="train-ways" aria-label="Ways to train">
        <Link to="/train/smart" className="choice-tile" data-testid="way-smart">
          <Icon name="sparkle" size={24} />
          <b>Smart circuit</b>
          <small>Picked for you</small>
        </Link>
        <Link to="/train/circuits" className="choice-tile" data-testid="way-circuit">
          <Icon name="train" size={24} />
          <b>Circuit</b>
          <small>Pick one</small>
        </Link>
        <Link to="/library?for=train" className="choice-tile" data-testid="way-carte">
          <Icon name="drill" size={24} />
          <b>À la carte</b>
          <small>Your library</small>
        </Link>
        <Link to="/train/play?mode=log" className="choice-tile" data-testid="way-log">
          <Icon name="note" size={24} />
          <b>Log</b>
          <small>Practice you did</small>
        </Link>
      </nav>
      <BoardCard />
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
  const week = progress.data ? calendar(days, day).at(-1) : undefined
  const month = monthStats(days, day)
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
        <span aria-hidden="true" className="pick-len">Ranks ›</span>
      </span>
      <span className="row train-cheer">
        {me.data && <MovingSprite look={me.data.sprite} move={any ? me.data.move : undefined} size={2} />}
        <span className="grow train-cheer-text" data-testid="train-cheer">{practiceCheer(month.days, monthName)}</span>
      </span>
      <span className="train-stars" role="img" aria-label={`${month.days} of ${length} days in ${monthName} danced`} data-testid="train-stars">
        {danced.map((d) => (
          <span key={d.n} className={d.done ? 'train-star train-star-on' : d.ahead ? 'train-star train-star-ahead' : 'train-star'} data-on={d.done ? '1' : undefined} />
        ))}
      </span>
      <span className="rk-stats train-stats" data-testid="train-stats">
        <span className="rk-stat"><b>{month.days}</b><span>days this month</span></span>
        <span className="rk-stat"><b>{month.minutes}</b><span>min this month</span></span>
        <span className="rk-stat"><b>{week?.minutes ?? 0}</b><span>min this week</span></span>
      </span>
    </Link>
  )
}
