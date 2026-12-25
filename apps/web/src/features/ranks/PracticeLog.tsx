import { useState } from 'react'
import { scoring } from '@8bit/shared'
import { useMySessions } from '../../data/hooks.ts'
import { useSessionTitle } from './useSessions.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { logDays, shiftMonth } from './logDays.ts'
import './ranks.css'
import { SessionFeel } from '../library/AssessParts.tsx'

const DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T12:00:00Z`)

/** "3 drills"; logged practice with no drills named shows nothing. */
const drillCount = (n: number) => (n ? `${n} ${n === 1 ? 'drill' : 'drills'}` : '')

/** Your practice log: every session, a month at a time. Nothing to keep up, just what you did. */
export function PracticeLog() {
  const today = useToday()
  const [month, setMonth] = useState(today.slice(0, 7))
  const sessions = useMySessions()
  const titleOf = useSessionTitle()
  const days = logDays(sessions.data ?? [], month, titleOf)
  const byId = new Map((sessions.data ?? []).map((x) => [x.id, x]))
  const total = days.reduce((n, d) => n + d.drills, 0)
  const oldest = sessions.data?.at(-1)
  const canOlder = !!oldest && scoring.localDay(oldest.startedAt, oldest.tz).slice(0, 7) < month
  const canNewer = month < today.slice(0, 7)

  return (
    <Screen name="practice-log" title="Practice log" back="/ranks">
      <div className="row rk-log-month">
        <button type="button" className="icon-btn" aria-label="Older month" disabled={!canOlder} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <h2 className="grow rk-log-h" aria-live="polite">{MONTH.format(at(`${month}-01`))}</h2>
        <button type="button" className="icon-btn" aria-label="Newer month" disabled={!canNewer} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <p className="muted rk-log-sum" data-testid="log-summary">
        {days.length} {days.length === 1 ? 'day' : 'days'} · {total} {total === 1 ? 'drill' : 'drills'}
      </p>
      <Status loading={sessions.isPending} error={sessions.error} />
      {sessions.data && days.length === 0 && <p className="muted">Nothing logged this month. Every day you dance counts.</p>}
      <div className="rk-log" data-testid="practice-log">
        {days.map((d) => (
          <section key={d.day} className="rk-log-day" aria-label={DAY.format(at(d.day))}>
            <h3 className="row rk-log-dayh">
              <span className="grow">{DAY.format(at(d.day))}</span>
              <span>{drillCount(d.drills)}</span>
            </h3>
            <ul className="list">
              {d.rows.map((r) => (
                <li key={r.id} className="list-row">
                  <span className="grow stack" style={{ gap: 0, minWidth: 0 }}>
                    <span className="rk-log-title">{r.title}</span>
                    {byId.get(r.id) && <SessionFeel s={byId.get(r.id)!} testid={`log-feel-${r.id}`} />}
                  </span>
                  <span className="muted">{drillCount(r.drills)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  )
}
