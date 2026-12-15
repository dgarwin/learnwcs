// The reminder job (WS-REMIND), as pure logic over injected dependencies: a
// store, a push sender and a clock. Firestore and FCM plug in through
// firestore.ts and fcm.ts; tests use the in-memory store.
//
// Every 15 minutes: for each person whose reminderState.nextAt has passed,
//  - push off, no chosen days or no device: park (nextAt null) until they
//    turn push on or open the app again;
//  - not yet their chosen local time, or not a chosen day: move nextAt to the
//    next chosen day and time;
//  - nothing new in their world since they last heard from us: skip, and try
//    again at the next chosen time, without moving the backoff along;
//  - otherwise: claim the send in a transaction (so overlapping runs never
//    double-send), send one push about the newest thing, prune dead tokens.
import { backoff } from '@8bit/shared'
import type { EventDoc, ItemType, ReminderStateDoc, SettingsDoc } from '@8bit/shared'
import { alignToPreference, scheduleAfter, type ReminderPrefs } from './align.ts'
import { onTonight } from './events.ts'
import { composeMessage, pickNews, type News, type ReminderMessage } from './messages.ts'

export interface DueState {
  uid: string
  state: ReminderStateDoc
  /** The store's version of the document as read (Firestore: its update time), for compare-and-set. */
  version?: unknown
}

export interface NewPoke {
  to: string
  from: string
  eventId?: string
  createdAt: string
}
export interface NewThing {
  id: string
  ownerId: string
  title: string
  createdAt: string
  /** Items only. */
  type?: ItemType
}

/** Everything the job reads and writes. One implementation per backend. */
export interface ReminderStore {
  /**
   * One page of states with nextAt <= nowIso, in nextAt order, starting after
   * `cursor` (from the previous page). `cursor` comes back null on the last page.
   */
  dueStates(nowIso: string, limit: number, cursor: unknown): Promise<{ states: DueState[]; cursor: unknown }>
  settings(uid: string): Promise<SettingsDoc | null>
  /**
   * Compare-and-set in a transaction: writes `next` only if the stored state
   * still has `expectNextAt` and isn't stopped. False if another run got there first.
   */
  updateState(uid: string, expectNextAt: string | null, next: ReminderStateDoc, version?: unknown): Promise<boolean>
  removeTokens(uid: string, tokens: string[]): Promise<void>
  getState(uid: string): Promise<ReminderStateDoc | null>
  /** An unconditional write, for app opens and settings changes. */
  setState(uid: string, state: ReminderStateDoc): Promise<void>

  // ---- what's new. Read once per run, from the news side: there are far
  // fewer new things than people, so the run costs O(news + due people). ----
  /** Pokes created after `since`. */
  recentPokes(since: string): Promise<NewPoke[]>
  /** People's items created after `since` (not events'). */
  recentItems(since: string): Promise<NewThing[]>
  /** People's published circuits created after `since`. */
  recentCircuits(since: string): Promise<NewThing[]>
  friendIds(uid: string): Promise<string[]>
  blockedIds(uid: string): Promise<string[]>
  placeIds(uid: string): Promise<string[]>
  event(eventId: string): Promise<EventDoc | null>
  displayName(uid: string): Promise<string | null>
}

export interface SendResult {
  /** Tokens FCM says are gone for good: they're removed from settings. */
  invalid: string[]
  sent: number
}
export interface PushSender {
  send(tokens: string[], msg: ReminderMessage): Promise<SendResult>
}

export interface RunDeps {
  store: ReminderStore
  sender: PushSender
  /** The clock: the run uses one "now" throughout. */
  now: () => Date
  pageSize?: number
  concurrency?: number
  /** Stop starting new pages after this long (wall clock); the rest go next run. */
  budgetMs?: number
  log?: (entry: Record<string, unknown>) => void
  /** Each send, for tests and the log. */
  onSend?: (uid: string, msg: ReminderMessage, at: Date) => void
}

export type Outcome = 'sent' | 'deferred' | 'parked' | 'nothing-new' | 'raced' | 'skipped' | 'error'

export interface RunStats {
  scanned: number
  pages: number
  ms: number
  outcomes: Record<Outcome, number>
  prunedTokens: number
}

export const PAGE_SIZE = 500
/** A send more than this late (the job was down) waits for the next chosen time instead. */
export const LATE_MS = 2 * 3600_000
/** With no record of the last open or send, look this far back for news. */
const DEFAULT_LOOKBACK_MS = 7 * 86_400_000

const iso = (d: Date) => d.toISOString()

/** The pure decision for one person, given what the store says. */
export async function processOne(
  store: ReminderStore, sender: PushSender, due: DueState, now: Date, onSend?: RunDeps['onSend'], index?: Promise<NewsIndex>,
): Promise<{ outcome: Outcome; pruned: number }> {
  const { uid, state } = due
  if (state.stopped || state.nextAt === null) return { outcome: 'skipped', pruned: 0 }
  const set = async (next: ReminderStateDoc, outcome: Outcome) =>
    ({ outcome: (await store.updateState(uid, state.nextAt, next, due.version)) ? outcome : 'raced', pruned: 0 }) as const

  const settings = await store.settings(uid)
  if (!settings || !settings.reminders.push || settings.reminders.days.length === 0 || settings.pushTokens.length === 0) {
    // Turning push on, or the next app open, sets a fresh schedule.
    return set({ ...state, nextAt: null }, 'parked')
  }
  const prefs: ReminderPrefs = settings.reminders
  const slot = alignToPreference(new Date(state.nextAt), prefs)
  if (!slot) return set({ ...state, nextAt: null }, 'parked')
  if (slot.getTime() > now.getTime()) return set({ ...state, nextAt: iso(slot) }, 'deferred')
  if (now.getTime() - slot.getTime() > LATE_MS) {
    const next = alignToPreference(new Date(now.getTime() + 1), prefs)
    return set({ ...state, nextAt: next ? iso(next) : null }, 'deferred')
  }

  const since = [state.lastOpenAt, state.lastSentAt].filter((x): x is string => !!x).sort().at(-1)
    ?? iso(new Date(now.getTime() - DEFAULT_LOOKBACK_MS))
  const news = await gatherNews(store, await (index ?? buildNewsIndex(store, now)), uid, since, now)
  if (!news) {
    // Nothing new: no message, and the backoff stays where it is. Look again at the next chosen time.
    const next = alignToPreference(new Date(now.getTime() + 1), prefs)
    return set({ ...state, nextAt: next ? iso(next) : null }, 'nothing-new')
  }

  const msg = composeMessage(news)
  const after = backoff.afterSend(state, now)
  if (!after.stopped && after.gapDays !== null) {
    // Count the gap in the person's local days from the slot, so sends stay at their chosen time.
    after.nextAt = scheduleAfter(slot, after.gapDays, prefs)?.toISOString() ?? null
  }
  // Claim first, then send: a crash between the two loses one reminder rather than sending two.
  if (!(await store.updateState(uid, state.nextAt, after, due.version))) return { outcome: 'raced', pruned: 0 }
  const res = await sender.send(settings.pushTokens, msg)
  onSend?.(uid, msg, now)
  if (res.invalid.length) await store.removeTokens(uid, res.invalid)
  return { outcome: 'sent', pruned: res.invalid.length }
}

/** News is looked for this far back at most: reminders stop 31 days after an open anyway. */
export const NEWS_WINDOW_MS = 32 * 86_400_000

type Thing = NewThing & { kind: 'item' | 'circuit' }

/** Everything new in the window, by the person it's news for. */
export interface NewsIndex {
  pokesTo: Map<string, NewPoke[]>
  thingsFor: Map<string, Thing[]>
}

/** Reads the window's pokes, items and circuits once, and fans them out to the authors' friends. */
export async function buildNewsIndex(store: ReminderStore, now: Date): Promise<NewsIndex> {
  const from = iso(new Date(now.getTime() - NEWS_WINDOW_MS))
  const nowIso = iso(now)
  const [pokes, items, circuits] = await Promise.all([store.recentPokes(from), store.recentItems(from), store.recentCircuits(from)])
  const pokesTo = new Map<string, NewPoke[]>()
  for (const p of pokes) {
    if (p.createdAt > nowIso) continue
    const list = pokesTo.get(p.to) ?? []
    list.push(p)
    pokesTo.set(p.to, list)
  }
  const things: Thing[] = [
    ...items.map((t) => ({ ...t, kind: 'item' as const })),
    ...circuits.map((t) => ({ ...t, kind: 'circuit' as const })),
  ].filter((t) => t.createdAt <= nowIso)
  const byAuthor = new Map<string, Thing[]>()
  for (const t of things) byAuthor.set(t.ownerId, [...(byAuthor.get(t.ownerId) ?? []), t])
  const thingsFor = new Map<string, Thing[]>()
  await pool([...byAuthor.keys()], 20, async (author) => {
    for (const f of await store.friendIds(author)) thingsFor.set(f, [...(thingsFor.get(f) ?? []), ...byAuthor.get(author)!])
  })
  for (const list of [...pokesTo.values(), ...thingsFor.values()]) list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return { pokesTo, thingsFor }
}

/** The one newest thing worth mentioning, by priority: a poke, a friend's item or circuit, an event tonight. */
export async function gatherNews(store: ReminderStore, index: NewsIndex, uid: string, since: string, now: Date): Promise<News | null> {
  const pokes = (index.pokesTo.get(uid) ?? []).filter((p) => p.createdAt > since)
  const things = (index.thingsFor.get(uid) ?? []).filter((t) => t.createdAt > since)
  // Blocks are only looked up when someone's news could be mentioned.
  const blocked = pokes.length || things.length ? new Set(await store.blockedIds(uid)) : new Set<string>()

  for (const p of pokes) {
    if (blocked.has(p.from)) continue
    const name = await store.displayName(p.from)
    if (!name) continue
    const ev = p.eventId ? await store.event(p.eventId) : null
    return { kind: 'poke', at: p.createdAt, from: { uid: p.from, name }, ...(ev ? { eventName: ev.name } : {}) }
  }

  const named: News[] = []
  for (const t of things) {
    if (blocked.has(t.ownerId)) continue
    const name = await store.displayName(t.ownerId)
    if (!name) continue
    named.push(t.kind === 'item'
      ? { kind: 'item', at: t.createdAt, from: { uid: t.ownerId, name }, itemId: t.id, itemType: t.type ?? 'note', title: t.title }
      : { kind: 'circuit', at: t.createdAt, from: { uid: t.ownerId, name }, circuitId: t.id, title: t.title })
    break // newest first: the first that can be named wins
  }
  const pick = pickNews(named)
  if (pick) return pick

  for (const eventId of await store.placeIds(uid)) {
    const ev = await store.event(eventId)
    if (ev && onTonight(ev, now)) return { kind: 'event', at: iso(now), eventId, eventName: ev.name, startTime: ev.startTime }
  }
  return null
}

/** Runs async work over items with at most `n` in flight. */
export async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>): Promise<void> {
  let i = 0
  const worker = async () => {
    while (i < items.length) await fn(items[i++])
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker))
}

/** One run of the job: every due person, in pages, at most `concurrency` at once. */
export async function runReminders(deps: RunDeps): Promise<RunStats> {
  const started = Date.now()
  const now = deps.now()
  const nowIso = iso(now)
  const pageSize = deps.pageSize ?? PAGE_SIZE
  const budget = deps.budgetMs ?? 270_000
  const stats: RunStats = {
    scanned: 0, pages: 0, ms: 0, prunedTokens: 0,
    outcomes: { sent: 0, deferred: 0, parked: 0, 'nothing-new': 0, raced: 0, skipped: 0, error: 0 },
  }
  let cursor: unknown = null
  // Built once, on the first page that needs it.
  let index: Promise<NewsIndex> | undefined
  const getIndex = () => (index ??= buildNewsIndex(deps.store, now))
  for (;;) {
    if (Date.now() - started > budget) {
      deps.log?.({ severity: 'WARNING', message: 'reminders: time budget used, the rest go next run', ...stats })
      break
    }
    const res = await deps.store.dueStates(nowIso, pageSize, cursor)
    const page = res.states
    stats.pages++
    stats.scanned += page.length
    await pool(page, deps.concurrency ?? 50, async (due) => {
      try {
        const r = await processOne(deps.store, deps.sender, due, now, deps.onSend, getIndex())
        stats.outcomes[r.outcome]++
        stats.prunedTokens += r.pruned
      } catch (e) {
        stats.outcomes.error++
        deps.log?.({ severity: 'ERROR', message: 'reminders: one person failed', uid: due.uid, error: e instanceof Error ? e.message : String(e) })
      }
    })
    cursor = res.cursor
    if (cursor === null) break
  }
  stats.ms = Date.now() - started
  deps.log?.({ severity: 'INFO', message: 'reminders: run done', ...stats })
  return stats
}

// ---------- fresh schedules: app opens and settings changes ----------

/** The state after an app open (or turning push on): first reminder the next chosen day. */
export function freshState(now: Date, settings: SettingsDoc | null): ReminderStateDoc {
  const s = backoff.onAppOpen(now)
  const r = settings?.reminders
  s.nextAt = r && r.push && r.days.length > 0 ? (scheduleAfter(now, s.gapDays ?? 1, r)?.toISOString() ?? null) : null
  return s
}

/** An app open: a fresh schedule, counted from now. */
export async function handleOpened(store: ReminderStore, uid: string, now: Date): Promise<ReminderStateDoc> {
  const next = freshState(now, await store.settings(uid))
  await store.setState(uid, next)
  return next
}

/** A write to users/{uid}/private/settings. */
export async function handleSettingsWritten(
  store: ReminderStore, uid: string, before: SettingsDoc | null, after: SettingsDoc | null, now: Date,
): Promise<'fresh' | 'park' | null> {
  const change = settingsChange(before, after)
  if (change === 'fresh') await store.setState(uid, freshState(now, after))
  if (change === 'park') {
    const cur = await store.getState(uid)
    if (cur && cur.nextAt !== null) await store.setState(uid, { ...cur, nextAt: null })
  }
  return change
}

const sameReminders = (a: SettingsDoc['reminders'], b: SettingsDoc['reminders']) =>
  a.push === b.push && a.time === b.time && a.tz === b.tz && [...a.days].sort().join() === [...b.days].sort().join()

/**
 * What a write to private/settings means for the schedule: 'fresh' when push
 * was turned on, its days, time or zone changed, or a first device arrived;
 * 'park' when push was turned off; null otherwise (e.g. a token refresh).
 */
export function settingsChange(before: SettingsDoc | null, after: SettingsDoc | null): 'fresh' | 'park' | null {
  if (!after) return before?.reminders.push ? 'park' : null
  if (!after.reminders.push) return before?.reminders.push ? 'park' : null
  if (!before || !before.reminders.push) return 'fresh'
  if (!sameReminders(before.reminders, after.reminders)) return 'fresh'
  if (before.pushTokens.length === 0 && after.pushTokens.length > 0) return 'fresh'
  return null
}
