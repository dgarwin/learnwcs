// Where the og service reads its data. `firestoreStore` reads Firestore with
// firebase-admin (the emulator in tests, Application Default Credentials in
// production); `memoryStore` serves the SEED world for unit tests and e2e.
// Every lookup answers undefined for "no such thing", never throws for it.
import { FieldPath, type Firestore } from 'firebase-admin/firestore'
import { Handle, Id, isPublicCircuit, isPublicItem, scoring, SEED } from '@8bit/shared'
import type { BoardRow, DayDoc, EventDoc, LeaderboardDoc, SessionDoc, ShareDoc, StatsDoc, UserDoc } from '@8bit/shared'
import { drillsByDay } from '../../../apps/web/src/features/ranks/progress.ts'
import type { ShelfAward } from '../../../apps/web/src/pixel/studio.ts'

export interface Dancer {
  uid: string
  user: UserDoc
}

/** The awards on a studio's shelf: a book per public collection, then a drill per public drill. */
export type Shelf = ShelfAward[]

/** A board as the share image needs it: rows in board order (most days first). */
export interface Board {
  scope: string
  rows: BoardRow[]
  updatedAt: string
  /** For friends-<shareId> boards: whose crew it is. */
  owner?: Dancer
}

export interface Store {
  dancerByHandle(handle: string): Promise<Dancer | undefined>
  dancer(uid: string): Promise<Dancer | undefined>
  /** What stands on their shelf: their public collections and drills. */
  studioShelf(uid: string): Promise<Shelf>
  /** A share link's drill or collection (shares/{id}), as anyone may read it. */
  share(shareId: string): Promise<ShareDoc | undefined>
  /**
   * `global`, `scene:<id>` (the jobs' leaderboards), `friends-<shareId>`
   * or `local-<shareId>` (that person's Local board: the people within 100 miles)
   * (computed). WS-LAUNCH: the friends board is addressed by an opaque share
   * id (shareIds/{id}, made by the api's POST /share/ids), never by uid, so
   * nobody can walk uids to read someone's friends.
   */
  board(scope: string): Promise<Board | undefined>
  event(eventId: string): Promise<EventDoc | undefined>
  /**
   * "Me": one dancer's practice days from `from` (yyyy-mm-dd) on, addressed by
   * the same opaque share id as their friends board, never by uid.
   */
  practice(shareId: string, from: string): Promise<Practice | undefined>
}

export interface Practice {
  owner: Dancer
  /** By local day (yyyy-mm-dd). */
  days: Record<string, DayDoc>
  /** Drills done by local day, from their sessions. */
  drills: Record<string, number>
}

/** Share ids: the api's POST /share/ids keys. */
export const SHARE_ID_RE = /^[A-Za-z0-9_:-]{1,128}$/

/** WS-LAUNCH: the demo share id the fake web client hands out for u_me (memory store only). */
export const DEMO_SHARE_IDS: Record<string, string> = { sbdemo00000000000000000000000000me: 'u_me' }

/** Board scopes the og service draws. */
export const SCOPE_RE = /^(global|scene:[a-z0-9-]{2,20}|friends-[A-Za-z0-9_:-]{1,128}|local-[A-Za-z0-9_:-]{1,128})$/

export const validHandle = (h: string) => Handle.safeParse(h).success
export const validId = (id: string) => Id.safeParse(id).success

/** More than this many don't fit on a shelf anyway. */
const MAX_SHELF = 20

/** Books, then drills (older videos, songs and notes don't count). */
function shelfOf(collections: number, drills: number): Shelf {
  return [...Array<ShelfAward>(Math.min(collections, MAX_SHELF)).fill('book'), ...Array<ShelfAward>(Math.min(drills, MAX_SHELF)).fill('drill')].slice(0, MAX_SHELF)
}

/** Share link ids: d-…, c-… (made by the app) or older random ones. */
export const SHARE_LINK_RE = /^[A-Za-z0-9_-]{1,100}$/

const rowOf = (d: Dancer, s: Pick<StatsDoc, 'days28' | 'minutes28'> | undefined): BoardRow => ({
  uid: d.uid, handle: d.user.handle, displayName: d.user.displayName, sprite: d.user.sprite,
  ...(d.user.move ? { move: d.user.move } : {}),
  days28: s?.days28 ?? 0, minutes28: s?.minutes28 ?? 0,
})

export function firestoreStore(db: Firestore): Store {
  const dancer = async (uid: string): Promise<Dancer | undefined> => {
    if (!validId(uid)) return undefined
    const snap = await db.doc(`users/${uid}`).get()
    return snap.exists ? { uid, user: snap.data() as UserDoc } : undefined
  }
  return {
    dancer,
    async dancerByHandle(handle) {
      const h = handle.toLowerCase()
      if (!validHandle(h)) return undefined
      const snap = await db.doc(`handles/${h}`).get()
      const uid = snap.exists ? (snap.get('uid') as unknown) : undefined
      return typeof uid === 'string' ? dancer(uid) : undefined
    },
    async studioShelf(uid) {
      if (!validId(uid)) return []
      // The same query as the api's public profile counts.
      const [items, circuits] = await Promise.all([
        db.collection('items').where('owner.kind', '==', 'user').where('owner.id', '==', uid).where('visibility', '==', 'public')
          .select('type').limit(MAX_SHELF * 2).get(),
        db.collection('circuits').where('owner.kind', '==', 'user').where('owner.id', '==', uid).where('visibility', '==', 'public')
          .select('name').limit(MAX_SHELF).get(),
      ])
      return shelfOf(circuits.size, items.docs.filter((d) => d.get('type') === 'drill').length)
    },
    async share(shareId) {
      if (!SHARE_LINK_RE.test(shareId)) return undefined
      const snap = await db.doc(`shares/${shareId}`).get()
      return snap.exists ? (snap.data() as ShareDoc) : undefined
    },
    async board(scope) {
      if (!SCOPE_RE.test(scope)) return undefined
      if (scope.startsWith('local-')) {
        // The Local board, by the same opaque share id: never by uid, so nobody can ask who's near someone.
        const share = await db.doc(`shareIds/${scope.slice('local-'.length)}`).get()
        const uid = share.exists && share.get('kind') === 'board' ? (share.get('uid') as unknown) : undefined
        if (typeof uid !== 'string' || !validId(uid)) return undefined
        const owner = await dancer(uid)
        if (!owner) return undefined
        const snap = await db.doc(`leaderboards/local-${uid}`).get()
        const b = snap.exists ? (snap.data() as LeaderboardDoc) : null
        return { scope, rows: b ? scoring.sortBoard(b.rows) : [], updatedAt: b?.updatedAt ?? new Date().toISOString(), owner }
      }
      if (!scope.startsWith('friends-')) {
        // Not computed yet (the hourly ranks job hasn't run): an empty board, like the friends one.
        const snap = await db.doc(`leaderboards/${scope}`).get()
        if (!snap.exists) return { scope, rows: [], updatedAt: new Date().toISOString() }
        const b = snap.data() as LeaderboardDoc
        return { scope, rows: scoring.sortBoard(b.rows), updatedAt: b.updatedAt }
      }
      // The friends board is computed, as the client does: you and your friends, by days.
      const key = scope.slice('friends-'.length)
      const share = await db.doc(`shareIds/${key}`).get()
      const uid = share.exists && share.get('kind') === 'board' ? (share.get('uid') as unknown) : undefined
      if (typeof uid !== 'string') return undefined
      const owner = await dancer(uid)
      if (!owner) return undefined
      const [as, bs] = await Promise.all([
        db.collection('friendships').where('a', '==', uid).get(),
        db.collection('friendships').where('b', '==', uid).get(),
      ])
      const ids = [uid, ...as.docs.map((d) => d.get('b') as string), ...bs.docs.map((d) => d.get('a') as string)]
      const unique = [...new Set(ids)].filter(validId)
      const userSnaps = await db.getAll(...unique.map((id) => db.doc(`users/${id}`)))
      const statSnaps = await db.getAll(...unique.map((id) => db.doc(`users/${id}/public/stats`)))
      const rows: BoardRow[] = []
      unique.forEach((id, i) => {
        if (!userSnaps[i].exists) return
        const stats = statSnaps[i].exists ? (statSnaps[i].data() as StatsDoc) : undefined
        rows.push(rowOf({ uid: id, user: userSnaps[i].data() as UserDoc }, stats))
      })
      const updatedAt = statSnaps.map((s) => (s.exists ? (s.get('updatedAt') as string) : '')).sort().pop() || new Date().toISOString()
      return { scope, rows: scoring.sortBoard(rows), updatedAt, owner }
    },
    async event(eventId) {
      if (!validId(eventId)) return undefined
      const snap = await db.doc(`events/${eventId}`).get()
      return snap.exists ? (snap.data() as EventDoc) : undefined
    },
    async practice(shareId, from) {
      if (!SHARE_ID_RE.test(shareId)) return undefined
      const share = await db.doc(`shareIds/${shareId}`).get()
      const uid = share.exists && share.get('kind') === 'board' ? (share.get('uid') as unknown) : undefined
      if (typeof uid !== 'string') return undefined
      const owner = await dancer(uid)
      if (!owner) return undefined
      // Sessions from the day before `from`: a session's local day can be a day behind its UTC time.
      const since = `${scoring.addDays(from, -1)}T00:00:00.000Z`
      const [snaps, sessions] = await Promise.all([
        db.collection(`users/${uid}/days`).where(FieldPath.documentId(), '>=', from).get(),
        db.collection(`users/${uid}/sessions`).where('startedAt', '>=', since).limit(500).get(),
      ])
      const days: Record<string, DayDoc> = {}
      for (const d of snaps.docs) days[d.id] = d.data() as DayDoc
      return { owner, days, drills: drillsByDay(sessions.docs.map((d) => d.data() as SessionDoc)) }
    },
  }
}

/** The SEED world (or a copy of it with changes), in memory. */
export function memoryStore(seed: typeof SEED = SEED, shareIds: Record<string, string> = DEMO_SHARE_IDS): Store {
  const dancer = async (uid: string) => (seed.users[uid] ? { uid, user: seed.users[uid] } : undefined)
  return {
    dancer,
    async dancerByHandle(handle) {
      const uid = seed.handles[handle.toLowerCase()]?.uid
      return uid ? dancer(uid) : undefined
    },
    async studioShelf(uid) {
      const circuits = Object.values(seed.circuits).filter((c) => c.owner.kind === 'user' && c.owner.id === uid && isPublicCircuit(c)).length
      const drills = Object.values(seed.items).filter((i) => i.owner.kind === 'user' && i.owner.id === uid && i.type === 'drill' && isPublicItem(i)).length
      return shelfOf(circuits, drills)
    },
    async share(shareId) {
      return seed.shares[shareId]
    },
    async board(scope) {
      if (!SCOPE_RE.test(scope)) return undefined
      if (scope.startsWith('local-')) {
        const uid = shareIds[scope.slice('local-'.length)]
        const owner = uid ? await dancer(uid) : undefined
        if (!uid || !owner) return undefined
        const b = seed.leaderboards[`local-${uid}`]
        return { scope, rows: b ? scoring.sortBoard(b.rows) : [], updatedAt: b?.updatedAt ?? seed.now, owner }
      }
      if (!scope.startsWith('friends-')) {
        const b = seed.leaderboards[scope]
        return b ? { scope, rows: scoring.sortBoard(b.rows), updatedAt: b.updatedAt } : { scope, rows: [], updatedAt: new Date().toISOString() }
      }
      const uid = shareIds[scope.slice('friends-'.length)]
      const owner = uid ? await dancer(uid) : undefined
      if (!uid || !owner) return undefined
      const ids = new Set([uid])
      for (const f of Object.values(seed.friendships)) {
        if (f.a === uid) ids.add(f.b)
        if (f.b === uid) ids.add(f.a)
      }
      const rows = [...ids].filter((id) => seed.users[id]).map((id) => rowOf({ uid: id, user: seed.users[id] }, seed.stats[id]))
      return { scope, rows: scoring.sortBoard(rows), updatedAt: seed.now, owner }
    },
    async event(eventId) {
      return seed.events[eventId]
    },
    async practice(shareId, from) {
      const uid = shareIds[shareId]
      const owner = uid ? await dancer(uid) : undefined
      if (!uid || !owner) return undefined
      const days: Record<string, DayDoc> = {}
      for (const [k, d] of Object.entries(seed.days)) {
        const [who, day] = k.split('/')
        if (who === uid && day >= from) days[day] = d
      }
      const sessions = Object.entries(seed.sessions).filter(([k]) => k.startsWith(`${uid}/`)).map(([, s]) => s)
      return { owner, days, drills: drillsByDay(sessions) }
    },
  }
}
