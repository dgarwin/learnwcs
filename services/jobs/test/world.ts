// A small world for the job tests: one person (u_me), friends, a fake clock
// that steps the job every 15 minutes, and the pushes it sent.
import type { EventDoc, SettingsDoc } from '@8bit/shared'
import { zonedInstant, localDayKey } from '../src/reminders/align.ts'
import { handleOpened, handleSettingsWritten, runReminders } from '../src/reminders/job.ts'
import type { ReminderMessage } from '../src/reminders/messages.ts'
import { emptyWorld, memorySender, memoryStore, type MemoryWorld } from '../src/reminders/memory.ts'

export const TZ = 'America/New_York'
export const STEP_MS = 15 * 60_000
export const ALL_DAYS: SettingsDoc['reminders']['days'] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export const settings = (over: Partial<SettingsDoc['reminders']> = {}, tokens = ['tok-1']): SettingsDoc => ({
  pushTokens: tokens,
  locationConsent: false,
  reminders: { push: true, days: ALL_DAYS, time: '18:30', tz: TZ, ...over },
})

export const BOP: EventDoc = {
  name: 'Bop Night', schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:30', tz: TZ,
  venue: 'The Hall', geo: { lat: 38.9, lng: -77.03, geohash: 'dqcjqc' }, scene: 'dc', code: 'BOP123',
}

export interface Sim {
  w: MemoryWorld
  store: ReturnType<typeof memoryStore>
  sender: ReturnType<typeof memorySender>
  now: Date
  sends: { at: Date; msg: ReminderMessage; uid: string }[]
  /** Runs the job every 15 minutes until `until`, calling `each` before every run. */
  runUntil(until: Date, each?: (now: Date) => void): Promise<void>
  open(at?: Date): Promise<void>
  setSettings(s: SettingsDoc): Promise<void>
}

/** Monday 2027-01-04, 10:00 in New York. */
export const START = zonedInstant(2027, 1, 4, 10, 0, TZ)

export function sim(start = START, s: SettingsDoc | null = settings()): Sim {
  const w = emptyWorld()
  w.users = { u_me: { displayName: 'Dani' }, u_maya: { displayName: 'Maya' }, u_jun: { displayName: 'Jun' } }
  w.friendships = [['u_maya', 'u_me'], ['u_jun', 'u_me']]
  if (s) w.settings.u_me = s
  const store = memoryStore(w)
  const sender = memorySender()
  const out: Sim = {
    w, store, sender, now: new Date(start), sends: [],
    async runUntil(until, each) {
      while (out.now.getTime() <= until.getTime()) {
        each?.(out.now)
        await runReminders({ store, sender, now: () => out.now, onSend: (uid, msg, at) => out.sends.push({ uid, msg, at }) })
        out.now = new Date(out.now.getTime() + STEP_MS)
      }
    },
    async open(at = out.now) {
      await handleOpened(store, 'u_me', at)
    },
    async setSettings(next) {
      const before = w.settings.u_me ?? null
      w.settings.u_me = next
      await handleSettingsWritten(store, 'u_me', before, next, out.now)
    },
  }
  return out
}

let n = 0
/** Maya posts a new item at `at`. */
export function mayaPosts(w: MemoryWorld, at: Date, title = 'Sugar push drill') {
  w.items[`it_${n++}`] = { owner: { kind: 'user', id: 'u_maya' }, type: 'drill', title, createdAt: at.toISOString() }
}

/** Every day at noon New York time, Maya posts something. */
export function dailyNews(w: MemoryWorld) {
  return (now: Date) => {
    if (localTime(now) === '12:00') mayaPosts(w, now, `Drill for ${localDayKey(now, TZ)}`)
  }
}

export function localTime(t: Date): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t)
}

/** Whole local days between two instants' calendar days. */
export function dayDiff(from: Date, to: Date, tz = TZ): number {
  return Math.round((Date.parse(localDayKey(to, tz)) - Date.parse(localDayKey(from, tz))) / 86_400_000)
}
