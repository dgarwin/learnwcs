// Words for times and schedules on the social screens.
import { useEffect, useState } from 'react'
import { eventTime, type EventDoc } from '@8bit/shared'

const { parseRule } = eventTime

const PLURAL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
const ONE = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "20:00" → "8 pm", "23:30" → "11:30 pm", "00:00" → "midnight". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  if (h === 0 && m === 0) return 'midnight'
  if (h === 12 && m === 0) return 'noon'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

/** "Thursdays", "Every day", "Tuesdays and Thursdays". */
export function days(schedule: string): string {
  const r = parseRule(schedule)
  if (r.freq === 'DAILY' || r.days.size === 7) return 'Every day'
  const names = [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => PLURAL[d])
  if (names.length === 0) return 'Now and then'
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "Thursdays · 8 pm to 11:30 pm" */
export function when(e: Pick<EventDoc, 'schedule' | 'startTime' | 'endTime'>): string {
  return `${days(e.schedule)} · ${clock(e.startTime)} to ${clock(e.endTime)}`
}

/** The next weekday it runs, as a word ("Thursday"), counting from a weekday (0 = Sunday). */
export function nextDay(schedule: string, fromWeekday: number): string | null {
  const r = parseRule(schedule)
  for (let i = 1; i <= 7; i++) {
    const d = (fromWeekday + i) % 7
    if (r.days.has(d)) return ONE[d]
  }
  return null
}

/** "2 h 41 min", "12 min", "less than a minute". */
export function duration(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'less than a minute'
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}

/** The time now, re-read every `everyMs` so countdowns move. */
export function useNow(everyMs = 15_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}
