import { useMemo, useState } from 'react'
import { scoring, type SessionDoc } from '@8bit/shared'
import { useLibrary, useMySessions } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useToday } from './useToday.ts'
import { logDays, shiftMonth } from './logDays.ts'
import './ranks.css'

const KIND: Record<SessionDoc['kind'], string> = {
  // Only in sessions saved before smart drills were removed; they still show and count.
  smart: 'Smart drills',
  circuit: 'Circuit',
  item: 'Drill',
  log: 'Logged practice',
}

const DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T12:00:00Z`)

/** Your practice log: every session, a month at a time. Nothing to keep up, just what you did. */
export function PracticeLog() {
  const today = useToday()
  const [month, setMonth] = useState(today.slice(0, 7))
  const sessions = useMySessions()
  const library = useLibrary()
  const titles = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of library.data ?? []) {
      if (e.item) m.set(e.item.id, e.item.title)
      if (e.circuit) m.set(e.circuit.id, e.circuit.name)
    }
    return m
  }, [library.data])
  const titleOf = (s: SessionDoc) => {
    if (s.note) return s.note
    const named = s.items.map((id) => titles.get(id)).filter((t): t is string => !!t)
    if (named.length === 0) return KIND[s.kind]
    return named.length === 1 ? named[0] : `${named[0]} +${named.length - 1}`
  }
  const days = logDays(sessions.data ?? [], month, titleOf)
  const total = Math.ceil(days.reduce((n, d) => n + d.seconds, 0) / 60)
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
        {days.length} {days.length === 1 ? 'day' : 'days'} · {total} min
      </p>
      <Status loading={sessions.isPending} error={sessions.error} />
      {sessions.data && days.length === 0 && <p className="muted">Nothing logged this month. Any minute you dance counts.</p>}
      <div className="rk-log" data-testid="practice-log">
        {days.map((d) => (
          <section key={d.day} className="rk-log-day" aria-label={DAY.format(at(d.day))}>
            <h3 className="row rk-log-dayh">
              <span className="grow">{DAY.format(at(d.day))}</span>
              <span>{d.minutes} min</span>
            </h3>
            <ul className="list">
              {d.rows.map((r) => (
                <li key={r.id} className="list-row">
                  <span className="grow rk-log-title">{r.title}</span>
                  <span className="muted">{r.minutes} min</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  )
}
