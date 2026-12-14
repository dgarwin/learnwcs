// "Is this event on tonight?" from its RRULE (FREQ=DAILY or FREQ=WEEKLY with
// BYDAY, the two shapes events use), in the event's own timezone.
import type { EventDoc } from '@8bit/shared'
import { localDayKey, localHhmm, localWeekday, safeTz } from './align.ts'

const BYDAY: Record<string, string> = { MO: 'mon', TU: 'tue', WE: 'wed', TH: 'thu', FR: 'fri', SA: 'sat', SU: 'sun' }

function rule(schedule: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of schedule.split(';')) {
    const [k, v] = part.split('=')
    if (k && v) out[k.trim().toUpperCase()] = v.trim().toUpperCase()
  }
  return out
}

/** True when the event happens today (its local day) and hasn't finished yet. */
export function onTonight(ev: Pick<EventDoc, 'schedule' | 'startTime' | 'endTime' | 'tz'>, now: Date): boolean {
  const tz = safeTz(ev.tz)
  const r = rule(ev.schedule)
  const today = localWeekday(now, tz)
  if (r.UNTIL && /^\d{8}/.test(r.UNTIL)) {
    const until = `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}`
    if (localDayKey(now, tz) > until) return false
  }
  let happens = false
  if (r.FREQ === 'DAILY') happens = true
  else if (r.FREQ === 'WEEKLY') {
    const days = (r.BYDAY ?? '').split(',').map((d) => BYDAY[d.replace(/^[+-]?\d+/, '')]).filter(Boolean)
    happens = days.includes(today)
  }
  if (!happens) return false
  const t = localHhmm(now, tz)
  // An event that runs past midnight (endTime < startTime) is still on until the small hours.
  const end = ev.endTime > ev.startTime ? ev.endTime : '23:59'
  return t < end
}
