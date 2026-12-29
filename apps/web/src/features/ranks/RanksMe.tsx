import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { scoring } from '@8bit/shared'
import { useMyStats, useMySessions } from '../../data/hooks.ts'
import { useDrillCounts } from './useSessions.ts'
import { LogEntry } from './LogEntry.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { calendar, dayLabel, monthStats } from './progress.ts'
import { Icon } from '../../pixel/icons.tsx'
import './ranks.css'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * S23 My progress (MyProgress.dc.html): training days and drills done. A
 * calendar of the last four weeks, then your latest practice. No minutes, no
 * streaks, nothing that runs out: rest days are just rest.
 */
export function RanksMe() {
  const progress = useMyStats()
  const s = progress.data?.stats
  const day = useToday()
  const drills = useDrillCounts()
  const weeks = progress.data ? calendar(progress.data.days, day, 4, drills) : []
  const thisWeek = weeks.at(-1)
  const month = monthStats(progress.data?.days ?? {}, day, drills)
  // The day whose drills are showing (long press on its square).
  const [openDay, setOpenDay] = useState<string | null>(null)

  return (
    <Screen name="ranks-me" title="History">
      <h2 className="sr-only">My progress</h2>
      <Link to="/leaderboards" className="list-row card rk-boards-link" data-testid="open-leaderboards">
        <Icon name="ranks" size={20} />
        <span className="grow stack" style={{ gap: 2 }}>
          <b>Leaderboards</b>
          <small className="muted">Friends, Local and Global</small>
        </span>
        <span aria-hidden="true">›</span>
      </Link>
      <Status loading={progress.isPending} error={progress.error} />
      {s && thisWeek && (
        <>
          <div className="rk-stats" data-testid="my-stats">
            <div className="rk-stat"><b data-testid="stat-days">{month.days}</b><span>days this month</span></div>
            <div className="rk-stat"><b data-testid="stat-drills">{month.drills}</b><span>{month.drills === 1 ? 'drill' : 'drills'} this month</span></div>
            <div className="rk-stat"><b data-testid="stat-week">{thisWeek.drills}</b><span>{thisWeek.drills === 1 ? 'drill' : 'drills'} this week</span></div>
          </div>

          <section className="card stack rk-cal" aria-labelledby="rk-cal-h">
            <h3 id="rk-cal-h" className="rk-h">Last 4 weeks</h3>
            <div className="rk-grid rk-weekdays" aria-hidden="true">
              {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
            </div>
            <ol className="rk-grid" data-testid="calendar">
              {weeks.flatMap((w) => w.days).map((d) => (
                <li key={d.day} className={`rk-day rk-${d.shade}${d.isToday ? ' rk-today' : ''}`} title={dayLabel(d)} data-day={d.day} data-shade={d.shade}>
                  <DayButton label={dayLabel(d)} onOpen={() => setOpenDay(d.day)} />
                </li>
              ))}
            </ol>
            <div className="rk-legend" aria-hidden="true">
              <span><i className="rk-rest" />rest</span>
              <span><i className="rk-some" />1–2 drills</span>
              <span><i className="rk-more" />3+ drills</span>
            </div>
          </section>
          <p className="muted rk-note">Every day you train stays on your calendar.</p>
          {openDay && <DayDrills day={openDay} onClose={() => setOpenDay(null)} />}

          <RecentPractice />
        </>
      )}
    </Screen>
  )
}

const RECENT = 5
const WHEN = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Your last few sessions, newest first, and the whole log a tap away. */
function RecentPractice() {
  const sessions = useMySessions()
  const recent = (sessions.data ?? []).slice(0, RECENT)
  return (
    <section className="card stack" aria-labelledby="rk-recent-h" data-testid="recent-practice">
      <h3 id="rk-recent-h" className="rk-h">Recent practice</h3>
      {sessions.data && recent.length === 0 && <p className="muted">Nothing yet. Every day you dance counts.</p>}
      {recent.length > 0 && (
        <ul className="list">
          {recent.map((x) => (
            <LogEntry key={x.id} s={x} when={WHEN.format(new Date(`${scoring.localDay(x.startedAt, x.tz)}T12:00:00Z`))} testid={`recent-${x.id}`} />
          ))}
        </ul>
      )}
      {(sessions.data?.length ?? 0) > 0 && (
        <Link to="/ranks/log" className="btn" data-testid="open-log">See all practice</Link>
      )}
    </section>
  )
}

const HOLD_MS = 450

/**
 * A day's square: a long press shows what you did that day. From a keyboard,
 * Enter or Space does the same, so it isn't touch-only.
 */
function DayButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  const timer = useRef(0)
  const cancel = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      className="rk-day-btn"
      aria-haspopup="dialog"
      onPointerDown={() => {
        cancel()
        timer.current = window.setTimeout(onOpen, HOLD_MS)
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      // No phone menu (copy, look up) on the long press.
      onContextMenu={(e) => e.preventDefault()}
      // A keyboard press (Enter or Space, no pointer) opens it; a tap doesn't, only holding.
      onClick={(e) => {
        if (e.detail === 0) onOpen()
      }}
    >
      <span className="sr-only">{label}. Hold to see the drills.</span>
    </button>
  )
}

const DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** The drills you did on one day: your sessions that day, as in Recent practice. */
function DayDrills({ day, onClose }: { day: string; onClose: () => void }) {
  const sessions = useMySessions()
  const id = useId()
  const close = useRef<HTMLButtonElement>(null)
  const that = (sessions.data ?? []).filter((x) => scoring.localDay(x.startedAt, x.tz) === day)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    close.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab') {
        e.preventDefault()
        close.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      back?.focus?.()
    }
  }, [onClose])
  return createPortal(
    <div className="info-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="info-modal rk-day-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} data-testid="day-drills">
        <h2 id={`${id}-t`} className="info-modal-title">{DAY.format(new Date(`${day}T12:00:00Z`))}</h2>
        {sessions.data && that.length === 0 && <p className="muted" style={{ margin: 0 }}>No drills that day.</p>}
        {that.length > 0 && (
          <ul className="list">
            {that.map((x) => <LogEntry key={x.id} s={x} testid={`day-${x.id}`} />)}
          </ul>
        )}
        <button ref={close} type="button" className="btn btn-primary btn-block" onClick={onClose}>Close</button>
      </div>
    </div>,
    document.body,
  )
}
