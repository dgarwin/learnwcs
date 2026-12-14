// The Firestore ReminderStore (Admin SDK). One store per run: events, names
// and friend lists are cached for the run's length.
//
// Due states come from a collection-group query on `private` by nextAt
// (single-field index in firebase/firestore.indexes.json), 500 at a time.
// Only reminderState documents have nextAt, so settings and presence never match.
//
// News is read from the news side, once per run (pokes, items and circuits of
// the last 32 days), so a run costs a few reads per due person, not a
// friendship query each.
import { type DocumentSnapshot, type Firestore, type Query, type Timestamp } from 'firebase-admin/firestore'
import { FieldValue } from 'firebase-admin/firestore'
import { EventDoc, ReminderStateDoc, SettingsDoc } from '@8bit/shared'
import type { DueState, NewPoke, NewThing, ReminderStore } from './job.ts'

/** A safety cap on one run's news reads. */
const NEWS_CAP = 20_000
const NEWS_PAGE = 1_000

/**
 * Coalesces calls made at about the same time into one batch call (at most
 * `max` keys). The job works on up to 50 people at once, so their settings
 * come in a few getAll calls instead of one read each.
 */
export function batcher<K, V>(run: (keys: K[]) => Promise<Map<K, V>>, max: number, waitMs = 2): (key: K) => Promise<V> {
  let queue: { key: K; resolve: (v: V) => void; reject: (e: unknown) => void }[] = []
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    if (timer) clearTimeout(timer)
    timer = null
    while (queue.length) {
      const batch = queue.splice(0, max)
      const keys = [...new Set(batch.map((b) => b.key))]
      run(keys).then(
        (m) => batch.forEach((b) => b.resolve(m.get(b.key) as V)),
        (e) => batch.forEach((b) => b.reject(e)),
      )
    }
  }
  return (key) =>
    new Promise<V>((resolve, reject) => {
      queue.push({ key, resolve, reject })
      if (queue.length >= max) flush()
      else timer ??= setTimeout(flush, waitMs)
    })
}

/** Every document of a query, newest first, a page at a time, up to the cap. */
async function readAll(q: Query, log: (e: Record<string, unknown>) => void, what: string): Promise<DocumentSnapshot[]> {
  const out: DocumentSnapshot[] = []
  let last: DocumentSnapshot | undefined
  for (;;) {
    const snap = await (last ? q.startAfter(last) : q).limit(NEWS_PAGE).get()
    out.push(...snap.docs)
    if (snap.size < NEWS_PAGE) break
    last = snap.docs[snap.size - 1]
    if (out.length >= NEWS_CAP) {
      log({ severity: 'WARNING', message: `reminders: more than ${NEWS_CAP} recent ${what}; using the newest` })
      break
    }
  }
  return out
}

export function firestoreStore(db: Firestore, log: (e: Record<string, unknown>) => void = () => {}): ReminderStore {
  const events = new Map<string, Promise<EventDoc | null>>()
  const names = new Map<string, Promise<string | null>>()
  const friends = new Map<string, Promise<string[]>>()
  const stateRef = (uid: string) => db.doc(`users/${uid}/private/reminderState`)

  const settingsOf = batcher<string, SettingsDoc | null>(async (uids) => {
    const snaps = await db.getAll(...uids.map((u) => db.doc(`users/${u}/private/settings`)))
    return new Map(snaps.map((s, i) => {
      const parsed = s.exists ? SettingsDoc.safeParse(s.data()) : null
      return [uids[i], parsed?.success ? parsed.data : null]
    }))
  }, 100)

  const nameOf = batcher<string, string | null>(async (uids) => {
    const snaps = await db.getAll(...uids.map((u) => db.doc(`users/${u}`)), { fieldMask: ['displayName'] })
    return new Map(snaps.map((s, i) => {
      const n = s.exists ? s.get('displayName') : null
      return [uids[i], typeof n === 'string' && n.trim() ? n : null]
    }))
  }, 100)

  const thing = (d: DocumentSnapshot, titleField: 'title' | 'name'): NewThing | null => {
    const owner = d.get('owner') as { kind?: unknown; id?: unknown } | undefined
    const title = d.get(titleField)
    const createdAt = d.get('createdAt')
    if (owner?.kind !== 'user' || typeof owner.id !== 'string' || typeof title !== 'string' || typeof createdAt !== 'string') return null
    const type = d.get('type')
    return { id: d.id, ownerId: owner.id, title, createdAt, ...(titleField === 'title' && typeof type === 'string' ? { type: type as NewThing['type'] } : {}) }
  }

  return {
    async dueStates(nowIso, limit, cursor) {
      let q = db.collectionGroup('private').where('nextAt', '<=', nowIso).orderBy('nextAt').limit(limit)
      if (cursor) q = q.startAfter(cursor as DocumentSnapshot)
      const snap = await q.get()
      const states: DueState[] = []
      for (const d of snap.docs) {
        const uid = d.ref.parent.parent?.id
        if (d.id !== 'reminderState' || !uid) continue
        const parsed = ReminderStateDoc.safeParse(d.data())
        if (parsed.success) states.push({ uid, state: parsed.data, version: d.updateTime })
        else log({ severity: 'WARNING', message: 'reminders: unreadable reminderState', uid })
      }
      return { states, cursor: snap.size === limit ? snap.docs[snap.size - 1] : null }
    },

    settings(uid) {
      return settingsOf(uid)
    },

    async getState(uid) {
      const snap = await stateRef(uid).get()
      if (!snap.exists) return null
      const parsed = ReminderStateDoc.safeParse(snap.data())
      return parsed.success ? parsed.data : null
    },

    async setState(uid, state) {
      await stateRef(uid).set(ReminderStateDoc.parse(state))
    },

    async updateState(uid, expectNextAt, next, version) {
      const ref = stateRef(uid)
      const body = ReminderStateDoc.parse(next)
      if (version) {
        // One write, only if nobody changed the document since this run read
        // it: the same compare-and-set as a transaction, in one round trip.
        try {
          await ref.update(body, { lastUpdateTime: version as Timestamp })
          return true
        } catch (e) {
          const code = (e as { code?: unknown }).code
          if (code === 9 || code === 5 || code === 'failed-precondition' || code === 'not-found') return false
          throw e
        }
      }
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists || snap.get('stopped') === true || (snap.get('nextAt') ?? null) !== expectNextAt) return false
        tx.set(ref, body)
        return true
      })
    },

    async removeTokens(uid, tokens) {
      if (tokens.length === 0) return
      await db.doc(`users/${uid}/private/settings`).update({ pushTokens: FieldValue.arrayRemove(...tokens) })
    },

    async recentPokes(since) {
      const docs = await readAll(db.collection('pokes').where('createdAt', '>', since).orderBy('createdAt', 'desc'), log, 'pokes')
      return docs.flatMap((d): NewPoke[] => {
        const [to, from, createdAt, eventId] = [d.get('to'), d.get('from'), d.get('createdAt'), d.get('eventId')]
        if (typeof to !== 'string' || typeof from !== 'string' || typeof createdAt !== 'string') return []
        return [{ to, from, createdAt, ...(typeof eventId === 'string' ? { eventId } : {}) }]
      })
    },

    async recentItems(since) {
      const q = db.collection('items').where('createdAt', '>', since).orderBy('createdAt', 'desc').select('owner', 'type', 'title', 'createdAt')
      return (await readAll(q, log, 'items')).map((d) => thing(d, 'title')).filter((x): x is NewThing => x !== null)
    },

    async recentCircuits(since) {
      const q = db.collection('circuits').where('published', '==', true).where('createdAt', '>', since)
        .orderBy('createdAt', 'desc').select('owner', 'name', 'createdAt')
      return (await readAll(q, log, 'circuits')).map((d) => thing(d, 'name')).filter((x): x is NewThing => x !== null)
    },

    friendIds(uid) {
      let p = friends.get(uid)
      if (!p) {
        const col = db.collection('friendships')
        p = Promise.all([col.where('a', '==', uid).select('b').get(), col.where('b', '==', uid).select('a').get()])
          .then(([as, bs]) => [...as.docs.map((d) => d.get('b') as string), ...bs.docs.map((d) => d.get('a') as string)])
        friends.set(uid, p)
      }
      return p
    },

    async blockedIds(uid) {
      const snap = await db.collection(`users/${uid}/blocks`).select().get()
      return snap.docs.map((d) => d.id)
    },

    async placeIds(uid) {
      const snap = await db.collection(`users/${uid}/places`).select().get()
      return snap.docs.map((d) => d.id)
    },

    event(id) {
      let p = events.get(id)
      if (!p) {
        p = db.doc(`events/${id}`).get().then((s) => {
          const parsed = s.exists ? EventDoc.safeParse(s.data()) : null
          return parsed?.success ? parsed.data : null
        })
        events.set(id, p)
      }
      return p
    },

    displayName(uid) {
      let p = names.get(uid)
      if (!p) {
        p = nameOf(uid)
        names.set(uid, p)
      }
      return p
    },
  }
}
