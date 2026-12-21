import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useLibrary, useMe, useMyStats } from '../../data/hooks.ts'
import { practiceOnly } from '../library/filter.ts'
import { useTrainCircuits } from './useTrainCircuits.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { practiceCheer } from './practiceCheer.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { ShareAction } from '../../ui/ShareAction.tsx'
import { calendar, monthStats, plural } from '../ranks/progress.ts'
import { useToday } from '../ranks/useToday.ts'
import '../ranks/ranks.css'
import './training.css'

/**
 * S15. Train, as three steps: put drills and videos in your library, build a
 * circuit from them, then practice (a smart circuit, a circuit, or log what
 * you already did). Each step has one button and shows when it's done, and
 * My practice sits below. Training is its own thing: nothing here touches
 * your studio. Everything is a suggestion: nothing is due, owed or missed.
 */
export function Train() {
  const library = useLibrary()
  const { circuits } = useTrainCircuits()
  const practice = practiceOnly(library.data ?? []).filter((e) => e.item)
  const hasLibrary = practice.length > 0
  const hasCircuit = circuits.length > 0
  return (
    <Screen name="train" title="Train" action={<ShareAction to="/share/board?board=me" label="Share my practice" />}>
      <ol className="train-steps" aria-label="Train in three steps" data-testid="train-steps">
        <Step n={1} done={hasLibrary} testid="step-library" title="Drills & videos"
          meta={hasLibrary ? `${practice.length} in your library` : 'Add your own, or a video to learn from'}
          to="/library?for=train" linkId="way-carte">
          <Link to="/library/add?for=train" className={hasLibrary ? 'btn' : 'btn btn-primary'} data-testid="add-to-library">+ Add</Link>
        </Step>
        <Step n={2} done={hasCircuit} testid="step-circuit" title="Build a circuit"
          meta={hasCircuit ? `${plural(circuits.length, 'circuit')} ready` : 'Steps in order, each with a length'}
          to="/train/circuits" linkId="way-circuits">
          <Link to="/circuits/new" className={hasLibrary && !hasCircuit ? 'btn btn-primary' : 'btn'} data-testid="new-circuit">+ New</Link>
        </Step>
        <li className="train-step" data-testid="step-practice">
          <span className="row train-step-head">
            <span className="train-step-n" aria-hidden="true">3</span>
            <b className="grow">Practice</b>
          </span>
          <nav className="train-ways" aria-label="Ways to practice">
            <Link to="/train/smart" className="choice-tile" data-testid="way-smart">
              <Icon name="sparkle" size={20} />
              <b>Smart</b>
            </Link>
            <Link to="/train/circuits" className="choice-tile" data-testid="way-circuit">
              <Icon name="train" size={20} />
              <b>Circuit</b>
            </Link>
            <Link to="/train/play?mode=log" className="choice-tile" data-testid="way-log">
              <Icon name="note" size={20} />
              <b>Log it</b>
            </Link>
          </nav>
        </li>
      </ol>
      <BoardCard />
    </Screen>
  )
}

/** One step of Train: its number (a check once done), what it is, and its one button. */
function Step({ n, done, testid, title, meta, to, linkId, children }: {
  n: number; done: boolean; testid: string; title: string; meta: string; to: string; linkId: string; children: ReactNode
}) {
  return (
    <li className={done ? 'train-step train-step-done' : 'train-step'} data-testid={testid} data-done={done ? '1' : undefined}>
      <span className="row train-step-head">
        <span className="train-step-n" aria-label={done ? `Step ${n}, done` : `Step ${n}`}>{done ? '✓' : n}</span>
        <Link to={to} className="grow train-step-main" data-testid={linkId}>
          <b>{title}</b>
          <span className="muted train-step-meta">{meta}</span>
        </Link>
        {children}
      </span>
    </li>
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
        <span className="rk-stat"><b>{month.minutes}</b><span>minutes</span></span>
        <span className="rk-stat"><b>{week?.minutes ?? 0}</b><span>min this week</span></span>
      </span>
    </Link>
  )
}
