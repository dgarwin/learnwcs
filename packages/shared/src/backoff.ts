// Gentle reminders. After an app open, the first reminder is a day later.
// Each reminder with no app open since doubles the gap (1, 2, 4, 8, 16 days),
// and after the 16-day one they stop for good, until the person opens the app.
// Sent on days 1, 3, 7, 15 and 31 after the last open.
import type { ReminderStateDoc } from './types.ts'

export const GAPS = [1, 2, 4, 8, 16] as const
const DAY_MS = 86_400_000

export function onAppOpen(now: Date): ReminderStateDoc {
  return {
    gapDays: GAPS[0],
    nextAt: new Date(now.getTime() + GAPS[0] * DAY_MS).toISOString(),
    stopped: false,
    lastOpenAt: now.toISOString(),
    lastSentAt: null,
  }
}

export function isDue(s: ReminderStateDoc, now: Date): boolean {
  return !s.stopped && s.nextAt !== null && Date.parse(s.nextAt) <= now.getTime()
}

/** The state after sending a reminder at `now`. */
export function afterSend(s: ReminderStateDoc, now: Date): ReminderStateDoc {
  const gap = s.gapDays ?? GAPS[GAPS.length - 1]
  if (gap >= GAPS[GAPS.length - 1]) {
    return { ...s, gapDays: null, nextAt: null, stopped: true, lastSentAt: now.toISOString() }
  }
  const next = gap * 2
  return { ...s, gapDays: next, nextAt: new Date(now.getTime() + next * DAY_MS).toISOString(), lastSentAt: now.toISOString() }
}
