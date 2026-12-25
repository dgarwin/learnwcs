// WS-RANKS jobs against Firestore (Admin SDK):
//
//  - creditSession: the trigger on users/{uid}/sessions/{id}. It recomputes
//    the local day(s) the session was and is on from every session of that
//    day, then users/{uid}/public/stats, in one transaction. Retries, edits
//    and deletes all converge on the same documents.
//  - runLeaderboards: the hourly run. It first heals any day a trigger
//    missed (recent sessions against their day documents), refreshes stats
//    whose 28-day window has moved on since they were written, then writes
//    leaderboards/global, leaderboards/scene:<id> and leaderboards/local-<uid>
//    (everyone within 100 miles of each person who set a location).
import { FieldPath, type DocumentReference, type DocumentSnapshot, type Firestore, type Query } from 'firebase-admin/firestore'
import { DayDoc, LocationDoc, SessionDoc, SettingsDoc, StatsDoc, UserDoc, scoring } from '@8bit/shared'
import { pool } from '../reminders/job.ts'
import {
  buildBoards, dayFromSessions, onBoard, pickTz, sessionDay, startedAtRange, statsFrom, validTz, windowKeys,
  type BoardPerson,
} from './credit.ts'

export type Log = (e: Record<string, unknown>) => void
export const SESSION_PATH = 'users/{uid}/sessions/{id}'
const PAGE = 500

const parse = <T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }, v: unknown): T | null => {
  const r = schema.safeParse(v)
  return r.success ? r.data : null
}
export const sessionOf = (snap: { exists: boolean; data(): unknown } | undefined): SessionDoc | null =>
  snap?.exists ? parse<SessionDoc>(SessionDoc, snap.data()) : null

/** The reminders zone in private/settings, if it is a real zone. */
async function settingsTz(db: Firestore, uid: string): Promise<string | null> {
  const s = await db.doc(`users/${uid}/private/settings`).get()
  const tz = s.exists ? parse<SettingsDoc>(SettingsDoc, s.data())?.reminders.tz : null
  return validTz(tz) ? tz : null
}

/**
 * Recomputes the given local days from their sessions, then the stats, in one
 * transaction. `tz` is the person's zone for "today".
 */
export async function recompute(db: Firestore, uid: string, days: string[], tz: string, now: Date, fallbackTz: string | null): Promise<StatsDoc> {
  const user = db.doc(`users/${uid}`)
  const dayRef = (d: string) => user.collection('days').doc(d)
  const [from, to] = windowKeys(now)
  return db.runTransaction(async (tx) => {
    // Reading the day documents first serialises triggers for the same day.
    const want = [...new Set(days)]
    if (want.length) await tx.getAll(...want.map(dayRef))
    const next = new Map<string, DayDoc | null>()
    for (const d of want) {
      const [lo, hi] = startedAtRange(d)
      const snap = await tx.get(user.collection('sessions').where('startedAt', '>=', lo).where('startedAt', '<', hi))
      const onDay = snap.docs.map((s) => sessionOf(s)).filter((s): s is SessionDoc => !!s && sessionDay(s, fallbackTz) === d)
      next.set(d, dayFromSessions(onDay))
    }
    const window = await tx.get(user.collection('days').where(FieldPath.documentId(), '>=', from).where(FieldPath.documentId(), '<=', to))
    const all: Record<string, DayDoc> = {}
    for (const s of window.docs) {
      const d = parse<DayDoc>(DayDoc, s.data())
      if (d) all[s.id] = d
    }
    for (const [d, doc] of next) {
      if (doc) {
        all[d] = doc
        tx.set(dayRef(d), doc)
      } else {
        delete all[d]
        tx.delete(dayRef(d))
      }
    }
    const stats = statsFrom(all, now, tz)
    tx.set(user.collection('public').doc('stats'), stats)
    return stats
  })
}

/**
 * The trigger: a session was created, changed or deleted. Recomputes the day
 * it was on and the day it is on now, and the stats.
 */
export async function creditSession(
  db: Firestore, uid: string, before: SessionDoc | null, after: SessionDoc | null, now: Date,
): Promise<{ days: string[]; stats: StatsDoc } | null> {
  if (!before && !after) return null
  const needFallback = [before, after].some((s) => s && !validTz(s.tz))
  const fallback = needFallback ? await settingsTz(db, uid) : null
  const days = [before, after].filter((s): s is SessionDoc => !!s).map((s) => sessionDay(s, fallback))
  const tz = pickTz(after?.tz, before?.tz, fallback)
  const stats = await recompute(db, uid, days, tz, now, fallback)
  return { days: [...new Set(days)], stats }
}

/** Every document of a query, a page at a time, in document order. */
async function* pages(q: Query): AsyncGenerator<DocumentSnapshot[]> {
  let last: DocumentSnapshot | undefined
  for (;;) {
    const snap = await (last ? q.startAfter(last) : q).limit(PAGE).get()
    if (snap.size) yield snap.docs
    if (snap.size < PAGE) return
    last = snap.docs[snap.size - 1]
  }
}

async function getAllIn(db: Firestore, refs: DocumentReference[], fieldMask?: string[]): Promise<DocumentSnapshot[]> {
  const out: DocumentSnapshot[] = []
  for (let i = 0; i < refs.length; i += 100) {
    const part = refs.slice(i, i + 100)
    if (part.length) out.push(...(await (fieldMask ? db.getAll(...part, { fieldMask }) : db.getAll(...part))))
  }
  return out
}

export interface RanksRunStats {
  /** People whose days were healed from their sessions. */
  healed: number
  /** People whose stats were recomputed because their window moved on. */
  refreshed: number
  /** People on the global board (before the top-100 cut). */
  people: number
  boards: string[]
  ms: number
}

/**
 * Heals days a trigger missed: sums the sessions of the last few days per
 * person and local day, and recomputes any day whose stored rawSeconds differ.
 * Only days fully covered by the sweep (yesterday on, in every zone) are checked.
 */
async function heal(db: Firestore, now: Date, log: Log, concurrency = 20): Promise<Set<string>> {
  const utcToday = scoring.localDay(now, 'UTC')
  const since = scoring.addDays(utcToday, -4)
  const firstChecked = scoring.addDays(utcToday, -1)
  const sums = new Map<string, Map<string, number>>() // uid → day → seconds
  const tzOf = new Map<string, string>() // uid → zone of their latest session
  const latest = new Map<string, string>()
  const fallbacks = new Map<string, Promise<string | null>>()
  const fallbackOf = (uid: string) => {
    let p = fallbacks.get(uid)
    if (!p) fallbacks.set(uid, (p = settingsTz(db, uid)))
    return p
  }
  for await (const docs of pages(db.collectionGroup('sessions').where('startedAt', '>=', since).orderBy('startedAt'))) {
    for (const d of docs) {
      const uid = d.ref.parent.parent?.id
      const s = sessionOf(d)
      if (!uid || !s) continue
      const day = sessionDay(s, validTz(s.tz) ? null : await fallbackOf(uid))
      if (day < firstChecked) continue
      if (!sums.has(uid)) sums.set(uid, new Map())
      const m = sums.get(uid)!
      m.set(day, (m.get(day) ?? 0) + Math.max(0, Math.round(s.seconds)))
      if (validTz(s.tz) && (latest.get(uid) ?? '') <= s.startedAt) {
        latest.set(uid, s.startedAt)
        tzOf.set(uid, s.tz)
      }
    }
  }
  const pairs = [...sums].flatMap(([uid, m]) => [...m.keys()].map((day) => ({ uid, day, sum: m.get(day)! })))
  const snaps = await getAllIn(db, pairs.map((p) => db.doc(`users/${p.uid}/days/${p.day}`)), ['rawSeconds'])
  const stale = new Map<string, string[]>()
  pairs.forEach((p, i) => {
    const raw = snaps[i].exists ? snaps[i].get('rawSeconds') : 0
    if (raw !== p.sum) stale.set(p.uid, [...(stale.get(p.uid) ?? []), p.day])
  })
  await pool([...stale], concurrency, async ([uid, days]) => {
    try {
      const fb = await fallbackOf(uid)
      await recompute(db, uid, days, pickTz(tzOf.get(uid), fb), now, fb)
    } catch (e) {
      log({ severity: 'ERROR', message: 'ranks: heal failed', uid, error: String(e) })
    }
  })
  if (stale.size) log({ severity: 'WARNING', message: `ranks: healed days for ${stale.size} people`, uids: [...stale.keys()].slice(0, 20) })
  return new Set(stale.keys())
}

/** The hourly run: heal, refresh, then write every board. */
export async function runLeaderboards(
  db: Firestore, now: Date, log: Log = () => {},
  // WS-LAUNCH: how many heals run at once. The Firestore emulator serialises
  // transactions that query, so the load run (services/jobs/load) heals one
  // at a time there; production keeps 20.
  opts: { healConcurrency?: number } = {},
): Promise<RanksRunStats> {
  const started = Date.now()
  const healed = await heal(db, now, log, opts.healConcurrency ?? 20)

  // Everyone with stats in the window. Stats are users/{uid}/public/stats.
  const stats = new Map<string, StatsDoc>()
  for await (const docs of pages(db.collectionGroup('public').orderBy(FieldPath.documentId()))) {
    for (const d of docs) {
      const uid = d.ref.parent.parent?.id
      if (d.id !== 'stats' || !uid) continue
      const s = parse<StatsDoc>(StatsDoc, d.data())
      if (s && onBoard(s)) stats.set(uid, s)
    }
  }

  // A window that moved on since the stats were written (a new local day):
  // recompute from the days, so nobody keeps days from more than 4 weeks ago.
  const uids = [...stats.keys()]
  const settings = await getAllIn(db, uids.map((u) => db.doc(`users/${u}/private/settings`)))
  const zone = new Map<string, string | null>()
  uids.forEach((u, i) => {
    const tz = settings[i].exists ? parse<SettingsDoc>(SettingsDoc, settings[i].data())?.reminders.tz : null
    zone.set(u, validTz(tz) ? tz : null)
  })
  const stale = uids.filter((u) => {
    if (healed.has(u)) return false
    const tz = pickTz(zone.get(u))
    return scoring.localDay(stats.get(u)!.updatedAt, tz) !== scoring.localDay(now, tz)
  })
  let refreshed = 0
  await pool(stale, 20, async (uid) => {
    try {
      stats.set(uid, await recompute(db, uid, [], pickTz(zone.get(uid)), now, zone.get(uid) ?? null))
      refreshed++
    } catch (e) {
      log({ severity: 'ERROR', message: 'ranks: stats refresh failed', uid, error: String(e) })
    }
  })
  // Healed people's stats were rewritten in heal(); read them again.
  if (healed.size) {
    const fresh = await getAllIn(db, [...healed].map((u) => db.doc(`users/${u}/public/stats`)))
    for (const s of fresh) {
      const uid = s.ref.parent.parent!.id
      const p = s.exists ? parse<StatsDoc>(StatsDoc, s.data()) : null
      if (p && onBoard(p)) stats.set(uid, p)
      else stats.delete(uid)
    }
  }

  const active = [...stats].filter(([, s]) => onBoard(s))
  const users = await getAllIn(db, active.map(([u]) => db.doc(`users/${u}`)), ['handle', 'displayName', 'sprite', 'homeScene', 'move'])
  const people: BoardPerson[] = []
  users.forEach((u, i) => {
    if (!u.exists) return
    const user = UserDoc.pick({ handle: true, displayName: true, sprite: true, homeScene: true, move: true }).safeParse(u.data())
    if (user.success) people.push({ uid: active[i][0], user: user.data, stats: active[i][1] })
  })

  // Everyone who set a location for the Local board, trained lately or not.
  const cells = new Map<string, string>()
  for await (const docs of pages(db.collection('locations').orderBy(FieldPath.documentId()))) {
    for (const d of docs) {
      const l = parse<LocationDoc>(LocationDoc, d.data())
      if (l) cells.set(d.id, l.geohash4)
    }
  }

  const boards = buildBoards(people, now, cells)
  // Scene boards nobody is on any more are emptied, not left stale; the Local
  // board of someone who took their location away is deleted.
  const existing = await db.collection('leaderboards').select().get()
  const made = new Set(boards.map((b) => b.scope))
  const gone: string[] = []
  for (const d of existing.docs) {
    if (made.has(d.id)) continue
    if (/^scene:[a-z0-9-]{2,20}$/.test(d.id)) boards.push({ scope: d.id, rows: [], updatedAt: now.toISOString() })
    else if (d.id.startsWith('local-')) gone.push(d.id)
  }
  for (let i = 0; i < boards.length; i += 400) {
    const batch = db.batch()
    for (const b of boards.slice(i, i + 400)) batch.set(db.doc(`leaderboards/${b.scope}`), b)
    await batch.commit()
  }
  for (let i = 0; i < gone.length; i += 400) {
    const batch = db.batch()
    for (const id of gone.slice(i, i + 400)) batch.delete(db.doc(`leaderboards/${id}`))
    await batch.commit()
  }

  // Local boards are one per located person: count them rather than list them.
  const out = { healed: healed.size, refreshed, people: people.length, boards: boards.map((b) => b.scope).filter((s) => !s.startsWith('local-')), local: boards.filter((b) => b.scope.startsWith('local-')).length, ms: Date.now() - started }
  log({ severity: 'INFO', message: 'ranks: boards written', ...out })
  return out
}
