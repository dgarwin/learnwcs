// WS-RANKS: the pure parts of the Ranks (S22), Me (S23) and Share board (S24)
// screens. Progress is training days and minutes only: no streaks, nothing
// that decays, nobody called last.
import { scoring, type BoardRow, type DayDoc } from '@8bit/shared'
import type { BoardScope } from '../../data/client.ts'

export type BoardTab = 'friends' | 'scene' | 'global'

export const BOARD_TABS: BoardTab[] = ['friends', 'scene', 'global']

/** "dc" → "DC", "bay-area" → "Bay Area". */
export function sceneLabel(scene: string | undefined): string {
  if (!scene) return 'Local'
  if (scene.length <= 3) return scene.toUpperCase()
  return scene.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

export function tabOf(param: string | null): BoardTab {
  return param === 'scene' || param === 'global' ? param : 'friends'
}

export function scopeOf(tab: BoardTab, homeScene: string | undefined): BoardScope {
  if (tab === 'global') return 'global'
  if (tab === 'scene') return `scene:${homeScene ?? 'dc'}`
  return 'friends'
}

export interface SplitBoard {
  /** People who trained in the last 4 weeks, in board order, numbered from 1. */
  ranked: (BoardRow & { place: number })[]
  /** Friends with nothing logged yet in the window: named, never numbered. */
  warming: BoardRow[]
}

/** Splits a board into the numbered part and the "warming up" part. Order is kept as given. */
export function splitBoard(rows: BoardRow[]): SplitBoard {
  const ranked: SplitBoard['ranked'] = []
  const warming: BoardRow[] = []
  for (const r of scoring.sortBoard(rows)) {
    if (r.days28 > 0 || r.minutes28 > 0) ranked.push({ ...r, place: ranked.length + 1 })
    else warming.push(r)
  }
  return { ranked, warming }
}

/** The podium as drawn: 2nd, 1st, 3rd (only the places that exist). */
export function podiumOrder<T>(top: T[]): { row: T; place: number }[] {
  const order = [1, 0, 2].filter((i) => i < top.length)
  return order.map((i) => ({ row: top[i], place: i + 1 }))
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// ---------- the Me page ----------

/** The local calendar day of `now` on this device. */
export function today(now: Date, tz = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  return scoring.localDay(now, tz)
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(day: string): number {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay()
  return (d + 6) % 7
}

export type Shade = 'rest' | 'some' | 'more' | 'ahead'

export interface CalendarDay {
  day: string
  /** Credited minutes (up to 20). */
  minutes: number
  /** rest: nothing yet that day; some: under 5 minutes; more: 5 or more; ahead: later this week. */
  shade: Shade
  counts: boolean
  isToday: boolean
}

export interface CalendarWeek {
  /** The Monday. */
  start: string
  days: CalendarDay[]
  /** Credited minutes that week. */
  minutes: number
  /** Training days that week. */
  trained: number
}

/**
 * The last four calendar weeks, Monday to Sunday, ending with this week.
 * Days after today are "ahead" (drawn empty, not as rest).
 */
export function calendar(days: Record<string, DayDoc>, todayKey: string, weeks = 4): CalendarWeek[] {
  const monday = scoring.addDays(todayKey, -weekdayOf(todayKey))
  const out: CalendarWeek[] = []
  for (let w = weeks - 1; w >= 0; w--) {
    const start = scoring.addDays(monday, -7 * w)
    const week: CalendarDay[] = []
    for (let i = 0; i < 7; i++) {
      const day = scoring.addDays(start, i)
      const d = days[day]
      const minutes = Math.ceil((d?.seconds ?? 0) / 60)
      const ahead = day > todayKey
      const counts = scoring.dayCounts(d)
      week.push({
        day, minutes, counts, isToday: day === todayKey,
        shade: ahead ? 'ahead' : !counts ? 'rest' : minutes < 5 ? 'some' : 'more',
      })
    }
    out.push({
      start, days: week,
      minutes: Math.ceil(week.reduce((n, d) => n + (days[d.day]?.seconds ?? 0), 0) / 60),
      trained: week.filter((d) => d.counts).length,
    })
  }
  return out
}

/** Your days and minutes this calendar month (up to today), from your day records. */
export function monthStats(days: Record<string, DayDoc>, todayKey: string): { days: number; minutes: number } {
  const month = todayKey.slice(0, 7)
  let n = 0
  let seconds = 0
  for (const [day, d] of Object.entries(days)) {
    if (!day.startsWith(month) || day > todayKey) continue
    if (scoring.dayCounts(d)) n++
    seconds += d.seconds
  }
  return { days: n, minutes: Math.ceil(seconds / 60) }
}

const LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const SHORT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T12:00:00Z`)

/** "Monday, December 14: 7 minutes" for screen readers and the tooltip. */
export function dayLabel(d: CalendarDay): string {
  const when = LONG.format(at(d.day))
  if (d.shade === 'ahead') return `${when}: still ahead`
  if (d.minutes === 0) return `${when}: rest day`
  return `${when}: ${plural(d.minutes, 'minute')}`
}

/** "Dec 8" */
export const shortDay = (day: string) => SHORT.format(at(day))
/** "DECEMBER" */
export const monthName = (day: string) => MONTH.format(at(day)).toUpperCase()

/** A week's bar height, 0 to 1, against the biggest week shown (at least an hour, so a quiet month still looks calm). */
export function barScale(weeks: CalendarWeek[]): (minutes: number) => number {
  const top = Math.max(60, ...weeks.map((w) => w.minutes))
  return (m) => Math.min(1, m / top)
}

/** The Me picture's headline (the og service draws the same words). */
export const ME_HEADLINE = (days: number) => `I trained ${days} ${days === 1 ? 'day' : 'days'} this month`
