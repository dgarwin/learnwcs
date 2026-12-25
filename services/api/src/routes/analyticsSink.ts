// WS-ANALYTICS: where collected events go, and the "once per user" ledger.
//
// - EventSink: BigQuery (insertAll into analytics.events) in production, or
//   an in-memory list in tests and when running against the emulator.
// - FirstsStore: which events each user has already sent. Every collected
//   event is a "first" (each funnel step and the feedback answer happen once
//   per person), so the collector drops repeats even if a phone's own
//   bookkeeping was cleared. Firestore keeps it in users/{uid}/private/analytics,
//   which the rules keep away from clients.
import type { Firestore } from 'firebase-admin/firestore'
import type { EventName, EventRow } from './analyticsEvents.ts'
import type { ActivityRow } from './activityEvents.ts'

export interface EventSink<R = EventRow> {
  readonly kind: string
  insert(rows: R[]): Promise<void>
}

export interface MemorySink<R = EventRow> extends EventSink<R> {
  readonly rows: R[]
  clear(): void
}

export function memorySink<R = EventRow>(): MemorySink<R> {
  const rows: R[] = []
  return {
    kind: 'memory',
    rows,
    async insert(r) {
      rows.push(...r.map((x) => ({ ...x })))
    },
    clear() {
      rows.length = 0
    },
  }
}

/** The part of @google-cloud/bigquery's Table this sink uses. */
export interface InsertTable {
  insert(rows: unknown[], opts?: { raw?: boolean; skipInvalidRows?: boolean; ignoreUnknownValues?: boolean }): Promise<unknown>
}

export interface BigQuerySinkOptions {
  projectId?: string
  dataset?: string
  table?: string
  /** For tests: the table to insert into, instead of a real client. */
  tableFor?: () => Promise<InsertTable>
}

/**
 * Streams activity rows into `dataset.activity`. The insertId is
 * uid:session:ts:name, so a batch the phone sends twice (a retry after a
 * timeout) is de-duplicated by BigQuery instead of counted twice.
 */
export function activitySink(opts: BigQuerySinkOptions = {}): EventSink<ActivityRow> {
  const inner = rawSink(opts.dataset ?? 'analytics', opts.table ?? 'activity', opts)
  return {
    kind: 'bigquery',
    insert: (rows) => inner(rows.map((r) => ({ insertId: `${r.uid}:${r.session}:${r.ts}:${r.name}`, json: r }))),
  }
}

function rawSink(dataset: string, table: string, opts: BigQuerySinkOptions) {
  let t: Promise<InsertTable> | undefined
  const open =
    opts.tableFor ??
    (async () => {
      const { BigQuery } = await import('@google-cloud/bigquery')
      return new BigQuery(opts.projectId ? { projectId: opts.projectId } : {}).dataset(dataset).table(table) as unknown as InsertTable
    })
  return async (rows: { insertId: string; json: unknown }[]) => {
    if (!rows.length) return
    t ??= open()
    await (await t).insert(rows, { raw: true })
  }
}

/**
 * Streams rows into `dataset.table` with insertAll. Each row's insertId is
 * uid:name, so BigQuery's best-effort de-duplication backs up the ledger.
 * The client library is loaded on first use, so the service starts fast and
 * tests never load it.
 */
export function bigQuerySink(opts: BigQuerySinkOptions = {}): EventSink {
  const inner = rawSink(opts.dataset ?? 'analytics', opts.table ?? 'events', opts)
  return {
    kind: 'bigquery',
    insert: (rows) => inner(rows.map((r) => ({ insertId: `${r.uid}:${r.name}`, json: r }))),
  }
}

export interface FirstsStore {
  /** Marks these names as sent for uid. Returns the ones that were new (the rest were sent before). */
  claim(uid: string, names: EventName[], at: string): Promise<Set<EventName>>
  /** Undoes a claim whose rows could not be written, so the phone's retry gets through. */
  release(uid: string, names: EventName[]): Promise<void>
}

export function memoryFirsts(): FirstsStore {
  const sent = new Map<string, Set<string>>()
  return {
    async claim(uid, names) {
      const mine = sent.get(uid) ?? new Set()
      sent.set(uid, mine)
      const fresh = new Set<EventName>()
      for (const n of names) {
        if (mine.has(n)) continue
        mine.add(n)
        fresh.add(n)
      }
      return fresh
    },
    async release(uid, names) {
      for (const n of names) sent.get(uid)?.delete(n)
    },
  }
}

/** The ledger in users/{uid}/private/analytics: {sent: {name: iso}}, updated in a transaction. */
export function firestoreFirsts(db: () => Firestore): FirstsStore {
  const ref = (uid: string) => db().doc(`users/${uid}/private/analytics`)
  return {
    async claim(uid, names, at) {
      const d = db()
      return d.runTransaction(async (tx) => {
        const snap = await tx.get(ref(uid))
        const sent = { ...((snap.get('sent') as Record<string, string> | undefined) ?? {}) }
        const fresh = new Set<EventName>()
        for (const n of names) {
          if (sent[n] || fresh.has(n)) continue
          sent[n] = at
          fresh.add(n)
        }
        if (fresh.size) tx.set(ref(uid), { sent }, { merge: true })
        return fresh
      })
    },
    async release(uid, names) {
      if (!names.length) return
      const { FieldValue } = await import('firebase-admin/firestore')
      await ref(uid).update(Object.fromEntries(names.map((n) => [`sent.${n}`, FieldValue.delete()])))
    },
  }
}

export interface AnalyticsDeps {
  sink: EventSink
  firsts: FirstsStore
  /** POST /analytics/activity's sink (analytics.activity). */
  activity: EventSink<ActivityRow>
}

/**
 * The defaults: BigQuery and the Firestore ledger in production; an
 * in-memory sink when ANALYTICS_SINK=memory or when running against the
 * Firestore emulator (local dev and tests never reach BigQuery).
 */
export function defaultAnalyticsDeps(db: () => Firestore, env: NodeJS.ProcessEnv = process.env): AnalyticsDeps {
  const memory = env.ANALYTICS_SINK === 'memory' || (!!env.FIRESTORE_EMULATOR_HOST && env.ANALYTICS_SINK !== 'bigquery')
  return {
    sink: memory
      ? memorySink()
      : bigQuerySink({ projectId: env.GOOGLE_CLOUD_PROJECT ?? env.GCP_PROJECT, dataset: env.ANALYTICS_DATASET, table: env.ANALYTICS_TABLE }),
    firsts: firestoreFirsts(db),
    activity: memory
      ? memorySink<ActivityRow>()
      : activitySink({ projectId: env.GOOGLE_CLOUD_PROJECT ?? env.GCP_PROJECT, dataset: env.ANALYTICS_DATASET, table: env.ANALYTICS_ACTIVITY_TABLE }),
  }
}
