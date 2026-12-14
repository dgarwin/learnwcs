// "Thursdays · 8 pm–11:30 pm" from an event's weekly RRULE and local times.
import type { EventDoc } from '@8bit/shared'

const DAYS: Record<string, string> = { MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays', TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays' }

export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`
}

export function eventTime(e: Pick<EventDoc, 'schedule' | 'startTime' | 'endTime'>): string {
  const by = /BYDAY=([A-Z,]+)/.exec(e.schedule)?.[1]
  const days = by ? by.split(',').map((d) => DAYS[d] ?? d).join(', ') : /FREQ=DAILY/.test(e.schedule) ? 'Every day' : ''
  const time = `${clock(e.startTime)}–${clock(e.endTime)}`
  return days ? `${days} · ${time}` : time
}
