// The Firestore DataClient (VITE_DATA=firestore). It reads Firestore directly
// under the security rules, writes the signed-in user's own documents
// directly, and sends every cross-user write to the api with the user's ID
// token (TECH_DESIGN.md section 1). Loaded lazily by select.ts.
//
// Sign-in itself is the onboarding screens' job: this client uses whoever is
// signed in to the Firebase Auth instance it is given.
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, setDoc, updateDoc, where,
  type DocumentReference, type Firestore, type QueryConstraint,
} from 'firebase/firestore'
import { asDrill, asLibraryItem } from './drill.ts'
import type { Auth, User } from 'firebase/auth'
import type { SmartPickRes, SmartSkipsRes } from '@8bit/shared'
import type { AdminBug, ShareDoc, ApiKeyInfo, MakeApiKeyRes } from '@8bit/shared'
import { ApiError, DISCOVER_LIMIT, inDiscover, STARTER_OWNER, SettingsDoc as SettingsDocSchema, eventTime, scoring, srs, drillNotes, type DiscoverTopDoc, type DrillNotesDoc, type HistoryShareDoc } from '@8bit/shared'
import type {
  AssessmentDoc,
  AddFriendReq, AddFriendRes, AdminEvent, AdminPerson, LocalRes, AddPlaceRes, ApiErrorCode, CheckinReq, CheckinRes, CircuitDoc, DayDoc,
  EventDoc, ItemDoc, LeaderboardDoc, LibraryDoc, LocationDoc, NearbyReq, NearbyRes, OwnerRef,
  PublicProfile, ReminderStateDoc, ReportReq, SessionDoc, SettingsDoc, StarterRes, StatsDoc, UserDoc, WithId,
  WorldEdgesRes,
} from '@8bit/shared'
import {
  DataError, type AdminReport, type BlockedPerson, type ReportAction, type BoardScope, type CircuitInput, type DataClient, type FeedEntry, type ItemInput, type LibraryEntry,
  type ProfilePatch, type World, type WorldNode,
} from './client.ts'
import { getFirebase } from './firebase.ts'
import { appCheckHeaders } from './appCheck.ts'
import type { EventNight, NightCheckin, SocialExtras } from '../features/social/types.ts'

export interface FirestoreClientOptions {
  auth?: Auth
  db?: Firestore
  /** Where the api lives. Defaults to VITE_API_URL, else /api (the Hosting rewrite). */
  apiBase?: string
  fetch?: typeof fetch
  now?: () => Date
  /** WS-LAUNCH: extra headers for api calls (App Check). Default: from the Firebase app's App Check, if on. */
  apiHeaders?: () => Promise<Record<string, string>>
  /** Signs out (log out, and after the account is deleted). Default: Firebase Auth signOut. */
  signOut?: () => Promise<void>
}

const FS_CODES: Partial<Record<string, ApiErrorCode>> = {
  'permission-denied': 'forbidden',
  'not-found': 'not_found',
  unauthenticated: 'unauthenticated',
  'invalid-argument': 'bad_request',
  'failed-precondition': 'bad_request',
  'already-exists': 'conflict',
  'resource-exhausted': 'rate_limited',
}

/** A Firestore error, by shape: FirestoreError instances can come from another copy of the SDK. */
function fsCode(e: unknown): string | undefined {
  const err = e as { name?: unknown; code?: unknown } | null
  return err && err.name === 'FirebaseError' && typeof err.code === 'string' ? err.code : undefined
}
const denied = (e: unknown) => fsCode(e) === 'permission-denied'

/** Runs a Firestore call and turns its errors into DataError. */
async function fs<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof DataError) throw e
    const code = fsCode(e)
    if (code) throw new DataError(FS_CODES[code] ?? 'internal', (e as Error).message)
    throw new DataError('internal', e instanceof Error ? e.message : String(e))
  }
}

/** A read that is null when missing or when the rules say no (not a friend, not yours). */
async function readOrNull<T>(ref: DocumentReference): Promise<WithId<T> | null> {
  try {
    const s = await getDoc(ref)
    return s.exists() ? ({ ...(s.data() as T), id: s.id }) : null
  } catch (e) {
    if (denied(e)) return null
    return fs(() => Promise.reject(e))
  }
}

/** Inputs never set the owner's name themselves; it's added from your profile. */
function stripName<T extends object>(input: T): T {
  const { ownerName: _drop, ...rest } = input as T & { ownerName?: string }
  return rest as T
}

function defaultSettings(): SettingsDoc {
  return {
    pushTokens: [], locationConsent: false,
    reminders: {
      push: false, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], time: '18:30',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  }
}

const newestFirst = <T extends { id: string; createdAt: string }>(a: T, b: T) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)

const EMPTY_STATS = (at: string): StatsDoc => ({ days28: 0, minutes28: 0, updatedAt: at })

export function createFirestoreClient(opts: FirestoreClientOptions = {}): DataClient & SocialExtras {
  const fb = opts.auth && opts.db ? { auth: opts.auth, db: opts.db } : getFirebase()
  const auth = opts.auth ?? fb.auth
  const db = opts.db ?? fb.db
  const apiBase = (opts.apiBase ?? (import.meta.env.VITE_API_URL as string | undefined) ?? '/api').replace(/\/$/, '')
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const now = opts.now ?? (() => new Date())
  const iso = () => now().toISOString()
  const extraHeaders = opts.apiHeaders ?? (() => appCheckHeaders('appCheck' in fb ? fb.appCheck : undefined))

  async function currentUser(): Promise<User | null> {
    await auth.authStateReady()
    return auth.currentUser
  }
  async function requireUser(): Promise<User> {
    const u = await currentUser()
    if (!u) throw new DataError('unauthenticated', 'sign in first')
    return u
  }
  const myUid = async () => (await requireUser()).uid
  /** A public drill or collection carries your display name (the rules check it); a private one doesn't. */
  const nameIfPublic = async (uid: string, visibility: string | undefined): Promise<{ ownerName?: string }> => {
    if (visibility !== 'public') return {}
    const u = await readOrNull<UserDoc>(doc(db, 'users', uid))
    return u?.displayName ? { ownerName: u.displayName } : {}
  }

  async function api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, signedIn = true): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json', ...(await extraHeaders()) }
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (signedIn) headers.authorization = `Bearer ${await (await requireUser()).getIdToken()}`
    let res: Response
    try {
      res = await doFetch(`${apiBase}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    } catch (e) {
      throw new DataError('internal', `could not reach the server: ${e instanceof Error ? e.message : String(e)}`)
    }
    const json = (await res.json().catch(() => null)) as unknown
    if (!res.ok) {
      const err = ApiError.safeParse(json)
      if (err.success) throw new DataError(err.data.error.code, err.data.error.message)
      throw new DataError(res.status === 404 ? 'not_found' : 'internal', `HTTP ${res.status}`)
    }
    return json as T
  }

  const userRef = (uid: string) => doc(db, 'users', uid)
  const mine = (uid: string, sub: string, id: string) => doc(db, 'users', uid, sub, id)

  async function friendIds(uid: string): Promise<string[]> {
    const col = collection(db, 'friendships')
    const [as, bs] = await fs(() => Promise.all([
      getDocs(query(col, where('a', '==', uid))),
      getDocs(query(col, where('b', '==', uid))),
    ]))
    return [...as.docs.map((d) => d.get('b') as string), ...bs.docs.map((d) => d.get('a') as string)]
  }

  async function friendProfiles(uid: string): Promise<WithId<UserDoc>[]> {
    const ids = await friendIds(uid)
    const users = await Promise.all(ids.map((id) => readOrNull<UserDoc>(userRef(id))))
    return users.filter((u): u is WithId<UserDoc> => u !== null)
  }

  async function ownerItems(owner: OwnerRef, extra: QueryConstraint[] = []): Promise<WithId<ItemDoc>[]> {
    const base = [where('owner.kind', '==', owner.kind), where('owner.id', '==', owner.id), ...extra]
    // Drills only (an old video with a link we can show counts: data/drill.ts); songs and notes are never shown.
    const run = async (cs: QueryConstraint[]) =>
      (await getDocs(query(collection(db, 'items'), ...cs))).docs
        .flatMap((d) => asLibraryItem({ ...(d.data() as ItemDoc), id: d.id }) ?? [])
    // All of your own; only the public ones of anyone else's.
    const me = (await currentUser())?.uid
    if (owner.kind === 'user' && owner.id === me) return fs(() => run(base))
    return fs(() => run([...base, where('visibility', '==', 'public')]))
  }

  /** A drill, or null: older songs and notes read as gone (videos read as drills: data/drill.ts). */
  const drillOnly = (it: WithId<ItemDoc> | null) => asDrill(it)

  async function libraryEntry(id: string, l: LibraryDoc): Promise<LibraryEntry> {
    const target = l.kind === 'item'
      ? { item: asLibraryItem(await readOrNull<ItemDoc>(doc(db, 'items', l.id))) ?? undefined }
      : { circuit: (await readOrNull<CircuitDoc>(doc(db, 'circuits', l.id))) ?? undefined }
    return { ...l, id, ...target }
  }

  async function myDays(uid: string): Promise<Record<string, DayDoc>> {
    const snap = await fs(() => getDocs(collection(db, 'users', uid, 'days')))
    return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as DayDoc]))
  }

  const client: DataClient & SocialExtras = {
    // ---- me and people ----
    async me() {
      const u = await currentUser()
      return u ? readOrNull<UserDoc>(userRef(u.uid)) : null
    },
    async saveMe(patch: ProfilePatch & { handle?: string }) {
      const uid = await myUid()
      const prev = await readOrNull<UserDoc>(userRef(uid))
      if (!prev && !patch.handle) throw new DataError('bad_request', 'claim a handle first')
      const next: UserDoc = {
        handle: prev?.handle ?? patch.handle!,
        displayName: patch.displayName ?? prev?.displayName ?? patch.handle!,
        role: patch.role ?? prev?.role ?? 'both',
        sprite: patch.sprite ?? prev?.sprite ?? DEFAULT_SPRITE,
        catchphrase: patch.catchphrase ?? prev?.catchphrase ?? '',
        studio: patch.studio ?? prev?.studio ?? { room: 'den' },
        homeScene: patch.homeScene ?? prev?.homeScene ?? 'dc',
        createdAt: prev?.createdAt ?? iso(),
        ...((patch.move ?? prev?.move) ? { move: patch.move ?? prev?.move } : {}),
        ...((patch.focus ?? prev?.focus) ? { focus: patch.focus ?? prev?.focus } : {}),
        ...((patch.level ?? prev?.level) ? { level: patch.level ?? prev?.level } : {}),
        // An empty list clears them.
        ...((patch.links ?? prev?.links)?.length ? { links: patch.links ?? prev?.links } : {}),
        // Admin-set: the rules keep it unchanged, so carry it over as it is.
        ...(prev?.coach !== undefined ? { coach: prev.coach } : {}),
      }
      await fs(() => setDoc(userRef(uid), next))
      return { ...next, id: uid }
    },
    claimHandle(handle) {
      return api<{ handle: string }>('POST', '/handles/claim', { handle })
    },
    findLocalDance(at) {
      return api<LocalRes>('POST', '/me/local', at)
    },
    async dances() {
      const snap = await fs(() => getDocs(collection(db, 'events')))
      return snap.docs.map((d) => {
        const e = d.data() as EventDoc
        return { id: d.id, name: e.name, venue: e.venue, scene: e.scene, geohash4: e.geo.geohash.slice(0, 4) }
      }).sort((a, b) => a.name.localeCompare(b.name))
    },
    async myLocation() {
      const uid = await myUid()
      const l = await readOrNull<LocationDoc>(doc(db, 'locations', uid))
      return l ? { geohash4: l.geohash4, label: l.label, setAt: l.setAt } : null
    },
    async setLocation(loc) {
      const uid = await myUid()
      const d: LocationDoc = { geohash4: loc.geohash4, label: loc.label.slice(0, 60), setAt: iso() }
      await fs(() => setDoc(doc(db, 'locations', uid), d))
      return d
    },
    async clearLocation() {
      const uid = await myUid()
      await fs(() => deleteDoc(doc(db, 'locations', uid)))
    },
    addFirstFriend() {
      return api<AddFriendRes>('POST', '/me/first-friend', {})
    },
    addStarter(req) {
      return api<StarterRes>('POST', '/me/starter', req ?? {})
    },
    async profile(handle) {
      try {
        return await api<PublicProfile>('GET', `/u/${encodeURIComponent(handle)}`, undefined, false)
      } catch (e) {
        if (e instanceof DataError && e.code === 'not_found') return null
        throw e
      }
    },
    user(uid) {
      return readOrNull<UserDoc>(userRef(uid))
    },
    async friends() {
      return friendProfiles(await myUid())
    },
    addFriend(req: AddFriendReq) {
      return api<AddFriendRes>('POST', '/friends', req)
    },

    // ---- the world ----
    async world(): Promise<World> {
      // Nodes come in the order they joined your world (friendship and place
      // dates), so the map's layout never moves anyone when someone new
      // arrives. Roads between friends come from GET /world, because the rules
      // hide other people's friendships.
      // Only Firestore reads, all at once: the roads (the api, which may be
      // waking up) and the "new" marks come after, from worldExtras().
      const uid = await myUid()
      const col = collection(db, 'friendships')
      const [me, as, bs, places] = await Promise.all([
        readOrNull<UserDoc>(userRef(uid)),
        fs(() => getDocs(query(col, where('a', '==', uid)))),
        fs(() => getDocs(query(col, where('b', '==', uid)))),
        fs(() => getDocs(collection(db, 'users', uid, 'places'))),
      ])
      if (!me) throw new DataError('unauthenticated', 'no profile yet')
      const fresh = new Set<string>()
      const person = (u: WithId<UserDoc>): WorldNode => ({
        id: u.id,
        kind: u.id === uid ? 'me' : u.coach === true ? 'coach' : 'friend',
        name: u.id === uid ? 'You' : u.displayName,
        sprite: u.sprite, ...(u.move ? { move: u.move } : {}), ref: { kind: 'user', id: u.id }, scene: u.homeScene, isNew: fresh.has(u.id),
      })
      const links = [
        ...as.docs.map((d) => ({ id: d.get('b') as string, at: String(d.get('createdAt') ?? '') })),
        ...bs.docs.map((d) => ({ id: d.get('a') as string, at: String(d.get('createdAt') ?? '') })),
      ]
      const joined: { at: string; node: WorldNode }[] = []
      await Promise.all([
        ...links.map(async (l) => {
          const u = await readOrNull<UserDoc>(userRef(l.id))
          if (u) joined.push({ at: l.at, node: person(u) })
        }),
        ...places.docs.map(async (p) => {
          const e = await readOrNull<EventDoc>(doc(db, 'events', p.id))
          if (e) joined.push({ at: String(p.get('addedAt') ?? ''), node: { id: e.id, kind: 'event', name: e.name, sprite: e.sprite, ref: { kind: 'event', id: e.id }, scene: e.scene, isNew: fresh.has(e.id) } })
        }),
      ])
      joined.sort((x, y) => x.at.localeCompare(y.at) || x.node.id.localeCompare(y.node.id))
      const nodes = [person({ ...me, id: uid }), ...joined.map((j) => j.node)]
      // Until the roads between friends come in (or without the api), roads run from you.
      return { nodes, edges: joined.map((j) => ({ from: uid, to: j.node.id })) }
    },
    async worldExtras() {
      const [feed, roads] = await Promise.all([
        client.sinceLastTime().catch(() => [] as FeedEntry[]),
        api<WorldEdgesRes>('GET', '/world').catch(() => null),
      ])
      return { edges: roads?.edges ?? null, fresh: [...new Set(feed.map((f) => f.who.ref.id))] }
    },
    async sinceLastTime() {
      const uid = await myUid()
      const state = await readOrNull<ReminderStateDoc>(mine(uid, 'private', 'reminderState'))
      const since = new Date(Date.parse(state?.lastOpenAt ?? iso()) - 86_400_000).toISOString()
      const [friends, places] = await Promise.all([
        friendProfiles(uid),
        fs(() => getDocs(collection(db, 'users', uid, 'places'))),
      ])
      const out: FeedEntry[] = []
      const recent = [where('createdAt', '>', since), orderBy('createdAt', 'desc')]
      await Promise.all(friends.map(async (f) => {
        const ref: OwnerRef = { kind: 'user', id: f.id }
        for (const it of await ownerItems(ref, recent)) {
          out.push({ id: it.id, kind: 'item', at: it.createdAt, who: { name: f.displayName, sprite: f.sprite, ref }, text: `added “${it.title}”`, href: `/s/${f.id}` })
        }
      }))
      await Promise.all(places.docs.map(async (p) => {
        const e = await readOrNull<EventDoc>(doc(db, 'events', p.id))
        if (!e) return
        const ref: OwnerRef = { kind: 'event', id: e.id }
        for (const it of await ownerItems(ref, [where('visibility', '==', 'public'), ...recent])) {
          out.push({ id: it.id, kind: 'item', at: it.createdAt, who: { name: e.name, sprite: e.sprite, ref }, text: `added “${it.title}”`, href: `/e/${e.id}` })
        }
      }))
      return out.sort((a, b) => b.at.localeCompare(a.at))
    },
    event(eventId) {
      return readOrNull<EventDoc>(doc(db, 'events', eventId))
    },
    addPlace(eventCode) {
      return api<AddPlaceRes>('POST', '/places', { eventCode })
    },

    // ---- content ----
    async items(owner) {
      await requireUser()
      return (await fs(() => ownerItems(owner))).sort(newestFirst)
    },
    async item(itemId) {
      return asLibraryItem(await readOrNull<ItemDoc>(doc(db, 'items', itemId)))
    },
    async saveItem(input: ItemInput, itemId?: string) {
      const uid = await myUid()
      const ref = itemId ? doc(db, 'items', itemId) : doc(collection(db, 'items'))
      const prev = itemId ? await readOrNull<ItemDoc>(ref) : null
      const next: ItemDoc = { ...stripName(input), owner: { kind: 'user', id: uid }, createdAt: prev?.createdAt ?? iso(), ...(await nameIfPublic(uid, input.visibility)) }
      await fs(() => setDoc(ref, next))
      return { ...next, id: ref.id }
    },
    async deleteItem(itemId) {
      const uid = await myUid()
      await fs(() => deleteDoc(doc(db, 'items', itemId)))
      // My own pointer to it goes too (others' entries just stop resolving).
      await fs(() => deleteDoc(mine(uid, 'library', itemId)))
    },
    async deleteCircuit(circuitId) {
      const uid = await myUid()
      await fs(() => deleteDoc(doc(db, 'circuits', circuitId)))
      await fs(() => deleteDoc(mine(uid, 'library', circuitId)))
    },
    async library() {
      const uid = await myUid()
      const snap = await fs(() => getDocs(query(collection(db, 'users', uid, 'library'), orderBy('savedAt', 'desc'))))
      return Promise.all(snap.docs.map((d) => libraryEntry(d.id, d.data() as LibraryDoc)))
    },
    async saveToLibrary(kind, id, tags = []) {
      const uid = await myUid()
      const target = await readOrNull(doc(db, kind === 'item' ? 'items' : 'circuits', id))
      if (!target) throw new DataError('not_found', `no ${kind} ${id}`)
      const entry: LibraryDoc = { kind, id, tags, savedAt: iso() }
      await fs(() => setDoc(mine(uid, 'library', id), entry))
      return libraryEntry(id, entry)
    },
    async starInLibrary(refId, starred) {
      const uid = await myUid()
      await fs(() => updateDoc(mine(uid, 'library', refId), { starred: starred ? true : deleteField() }))
    },
    async tagInLibrary(refId, tags) {
      const uid = await myUid()
      await fs(() => updateDoc(mine(uid, 'library', refId), { tags }))
    },
    async removeFromLibrary(refId) {
      const uid = await myUid()
      await fs(() => deleteDoc(mine(uid, 'library', refId)))
    },
    async circuits(owner) {
      const uid = await myUid()
      const cs = [where('owner.kind', '==', owner.kind), where('owner.id', '==', owner.id)]
      // Someone else's: their public ones (an event's: its published ones).
      if (owner.kind === 'event') cs.push(where('published', '==', true))
      else if (owner.id !== uid) cs.push(where('visibility', '==', 'public'))
      try {
        const snap = await getDocs(query(collection(db, 'circuits'), ...cs))
        return snap.docs.map((d) => ({ ...(d.data() as CircuitDoc), id: d.id })).sort(newestFirst)
      } catch (e) {
        if (denied(e)) return []
        return fs(() => Promise.reject(e))
      }
    },
    circuit(circuitId) {
      return readOrNull<CircuitDoc>(doc(db, 'circuits', circuitId))
    },
    async discoverDrills() {
      const uid = await myUid()
      // Read more than are shown: some turned Discover on but aren't ready for it (inDiscover).
      const snap = await fs(() => getDocs(query(collection(db, 'items'), where('visibility', '==', 'public'), where('discover', '==', true), orderBy('createdAt', 'desc'), limit(DISCOVER_LIMIT * 3))))
      return snap.docs
        .map((d) => drillOnly({ ...(d.data() as ItemDoc), id: d.id }))
        .filter((it): it is WithId<ItemDoc> => !!it && inDiscover(it) && it.owner.id !== uid && it.owner.id !== STARTER_OWNER)
        .slice(0, DISCOVER_LIMIT)
    },
    async discoverCollections() {
      const uid = await myUid()
      const snap = await fs(() => getDocs(query(collection(db, 'circuits'), where('visibility', '==', 'public'), where('discover', '==', true), orderBy('createdAt', 'desc'), limit(DISCOVER_LIMIT))))
      return snap.docs
        .map((d) => ({ ...(d.data() as CircuitDoc), id: d.id }))
        .filter((c) => c.owner.id !== uid && c.owner.id !== STARTER_OWNER)
    },
    async songTitle(url: string) {
      return (await api<{ title: string | null }>('GET', `/song?url=${encodeURIComponent(url)}`, undefined, false)).title
    },
    async apiKeys() {
      return (await api<{ keys: ApiKeyInfo[] }>('GET', '/me/keys')).keys
    },
    makeApiKey(name: string) {
      return api<MakeApiKeyRes>('POST', '/me/keys', { name })
    },
    async revokeApiKey(id: string) {
      await api<{ ok: true }>('DELETE', `/me/keys/${encodeURIComponent(id)}`)
    },
    async topDrills() {
      await requireUser()
      const top = await readOrNull<DiscoverTopDoc>(doc(db, 'discover', 'top'))
      return top?.drills ?? []
    },
    async saveCircuit(input: CircuitInput, circuitId?: string) {
      const uid = await myUid()
      const ref = circuitId ? doc(db, 'circuits', circuitId) : doc(collection(db, 'circuits'))
      const prev = circuitId ? await readOrNull<CircuitDoc>(ref) : null
      const next: CircuitDoc = {
        ...stripName(input), owner: { kind: 'user', id: uid }, createdAt: prev?.createdAt ?? iso(),
        totalSec: input.steps.reduce((s, x) => s + x.seconds, 0),
        ...(await nameIfPublic(uid, input.visibility)),
      }
      await fs(() => setDoc(ref, next))
      return { ...next, id: ref.id }
    },

    async share(input, id) {
      return (await api<{ id: string }>('POST', '/shares', { ...input, id })).id
    },
    shared(shareId) {
      return readOrNull<ShareDoc>(doc(db, 'shares', shareId))
    },
    async unshare(shareId) {
      await api<{ ok: true }>('DELETE', `/shares/${encodeURIComponent(shareId)}`)
    },

    // ---- training ----
    async logSession(s: SessionDoc) {
      const uid = await myUid()
      await fs(() => setDoc(doc(collection(db, 'users', uid, 'sessions')), s))
      // The jobs credit the day from the session; this is the same sum, shown straight away.
      const day = scoring.localDay(s.startedAt, s.tz)
      const prev = await readOrNull<DayDoc>(mine(uid, 'days', day))
      const credit = scoring.creditDay(prev ? { seconds: prev.seconds, rawSeconds: prev.rawSeconds } : undefined, s.seconds)
      return { day, credit }
    },
    async mySessions() {
      const uid = await myUid()
      const snap = await fs(() => getDocs(query(collection(db, 'users', uid, 'sessions'), orderBy('startedAt', 'desc'), limit(200))))
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as SessionDoc) }))
    },
    async assessments() {
      const uid = await myUid()
      const snap = await fs(() => getDocs(collection(db, 'users', uid, 'assessments')))
      return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as AssessmentDoc]))
    },
    async assess(itemId, rating, at) {
      const uid = await myUid()
      const ref = mine(uid, 'assessments', itemId)
      const doc: AssessmentDoc = srs.withRating(await readOrNull<AssessmentDoc>(ref), { rating, at })
      await fs(() => setDoc(ref, doc))
      return doc
    },
    async drillNotes(itemId) {
      const uid = await myUid()
      return (await readOrNull<DrillNotesDoc>(mine(uid, 'drillNotes', itemId)))?.notes ?? []
    },
    async setDrillNote(itemId, at, text) {
      const uid = await myUid()
      const ref = mine(uid, 'drillNotes', itemId)
      const notes = drillNotes.withNote((await readOrNull<DrillNotesDoc>(ref))?.notes, at, text)
      await fs(() => setDoc(ref, { notes } satisfies DrillNotesDoc))
      return notes
    },
    async historyShared() {
      const uid = await myUid()
      return (await readOrNull<HistoryShareDoc>(doc(db, 'users', uid, 'public', 'history')))?.shared ?? false
    },
    async setHistoryShared(shared) {
      const uid = await myUid()
      await fs(() => setDoc(doc(db, 'users', uid, 'public', 'history'), { shared } satisfies HistoryShareDoc))
    },
    async friendHistory(friendUid) {
      await myUid()
      const share = await readOrNull<HistoryShareDoc>(doc(db, 'users', friendUid, 'public', 'history')).catch(() => null)
      if (!share?.shared) return null
      try {
        const snap = await getDocs(collection(db, 'users', friendUid, 'assessments'))
        return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as AssessmentDoc]))
      } catch {
        return null // not friends (any more)
      }
    },
    async myStats() {
      const uid = await myUid()
      const [stats, days] = await Promise.all([readOrNull<StatsDoc>(doc(db, 'users', uid, 'public', 'stats')), myDays(uid)])
      const s = stats ? { days28: stats.days28, minutes28: stats.minutes28, updatedAt: stats.updatedAt } : EMPTY_STATS(iso())
      return { stats: s, days }
    },
    async leaderboard(scope: BoardScope): Promise<LeaderboardDoc> {
      if (scope !== 'friends') {
        await requireUser()
        // Your Local board is leaderboards/local-<your uid>, written by the hourly job.
        const id = scope === 'local' ? `local-${await myUid()}` : scope
        const b = await readOrNull<LeaderboardDoc>(doc(db, 'leaderboards', id))
        return b ? { scope: b.scope, rows: b.rows, updatedAt: b.updatedAt } : { scope, rows: [], updatedAt: iso() }
      }
      const uid = await myUid()
      const me = await readOrNull<UserDoc>(userRef(uid))
      const people = [...(me ? [me] : []), ...(await friendProfiles(uid))]
      const rows = (await Promise.all(people.map(async (u) => {
        const st = await readOrNull<StatsDoc>(doc(db, 'users', u.id, 'public', 'stats'))
        return st ? { uid: u.id, handle: u.handle, displayName: u.displayName, sprite: u.sprite, days28: st.days28, minutes28: st.minutes28 } : null
      }))).filter((r) => r !== null)
      return { scope: 'friends', rows: scoring.sortBoard(rows), updatedAt: iso() }
    },

    // ---- social: writes and nearby go through the api; check-ins are read directly ----
    checkin(req: CheckinReq) {
      return api<CheckinRes>('POST', '/checkins', req)
    },
    nearby() {
      return api<NearbyRes>('GET', '/nearby')
    },
    setNearby(req: NearbyReq) {
      return api<NearbyRes>('POST', '/nearby', req)
    },
    async eventNight(eventId): Promise<EventNight> {
      const uid = await myUid()
      const e = await readOrNull<EventDoc>(doc(db, 'events', eventId))
      if (!e) return { eventId, day: '', mine: null, friends: [] }
      const day = eventTime.checkinSlot(e, now()).day
      // The rules let me get my own and my friends' check-ins (never list a night).
      const at = async (who: string): Promise<NightCheckin | null> => {
        const c = await readOrNull<{ status: NightCheckin['status']; expiresAt: unknown }>(doc(db, 'checkins', `${eventId}_${day}`, 'people', who))
        if (!c) return null
        const exp = c.expiresAt as { toMillis?: () => number } | string
        const ms = typeof exp === 'string' ? Date.parse(exp) : exp?.toMillis?.() ?? 0
        return ms > now().getTime() ? { uid: who, status: c.status } : null
      }
      const [mine, ...friends] = await Promise.all([at(uid), ...(await friendIds(uid)).map(at)])
      return { eventId, day, mine: mine?.status ?? null, friends: friends.filter((f) => f !== null) }
    },

    // ---- settings ----
    async settings() {
      const uid = await myUid()
      const s = await readOrNull<SettingsDoc>(mine(uid, 'private', 'settings'))
      if (!s) return defaultSettings()
      const { id: _id, ...rest } = s
      return rest
    },
    // Read and write in one transaction, so a push token the api saves at the
    // same moment (POST /push/register) is never overwritten. The jobs
    // trigger on this document starts or parks the reminder schedule.
    async saveSettings(patch: Partial<SettingsDoc>) {
      const uid = await myUid()
      const ref = mine(uid, 'private', 'settings')
      return fs(() => runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        const prev = snap.exists() ? (snap.data() as SettingsDoc) : defaultSettings()
        const parsed = SettingsDocSchema.safeParse({ ...prev, ...patch })
        if (!parsed.success) throw new DataError('bad_request', parsed.error.issues[0]?.message ?? 'invalid settings')
        tx.set(ref, parsed.data)
        return parsed.data
      }))
    },
    async registerPush(token) {
      await api('POST', '/push/register', { token })
    },
    async report(req: ReportReq) {
      await api('POST', '/reports', req)
    },
    async reportBug(req) {
      await api('POST', '/bugs', req)
    },
    async smartPick(req) {
      return api<SmartPickRes>('POST', '/smart/pick', req)
    },
    async smartSkip(req) {
      await api('POST', '/smart/skip', req)
    },
    async smartSkips() {
      return (await api<SmartSkipsRes>('GET', '/smart/skips')).skips
    },

    // ---- WS-LAUNCH ----
    async blocked() {
      return (await api<{ blocked: BlockedPerson[] }>('GET', '/blocks')).blocked
    },
    async block(uid) {
      await api('POST', '/blocks', { uid })
    },
    async unblock(uid) {
      await api('DELETE', `/blocks/${encodeURIComponent(uid)}`)
    },
    async adminReports() {
      return (await api<{ reports: AdminReport[] }>('GET', '/admin/reports')).reports
    },
    async adminEvents() {
      return (await api<{ events: AdminEvent[] }>('GET', '/admin/events')).events
    },
    saveEvent(req) {
      return api<AdminEvent>('POST', '/admin/events', req)
    },
    async adminPeople(q) {
      return (await api<{ people: AdminPerson[] }>('GET', `/admin/people?q=${encodeURIComponent(q)}`)).people
    },
    async setCoach(uid, coach) {
      await api('POST', `/admin/people/${encodeURIComponent(uid)}`, { coach })
    },
    async resolveReport(reportId, action: ReportAction) {
      await api('POST', `/admin/reports/${encodeURIComponent(reportId)}`, { action })
    },
    async adminBugs() {
      return (await api<{ bugs: AdminBug[] }>('GET', '/admin/bugs')).bugs
    },
    async closeBug(bugId) {
      await api('POST', `/admin/bugs/${encodeURIComponent(bugId)}`, {})
    },
    async account() {
      const u = await currentUser()
      if (!u || u.isAnonymous) return { email: null, via: 'guest' as const }
      const google = u.providerData.some((p) => p.providerId === 'google.com')
      return { email: u.email, via: google ? 'google' as const : 'email' as const }
    },
    async changeEmail(email) {
      const u = await currentUser()
      if (!u || u.isAnonymous) throw new DataError('unauthenticated', 'Save your dancer first.')
      const { verifyBeforeUpdateEmail } = await import('firebase/auth')
      try {
        await verifyBeforeUpdateEmail(u, email, { url: `${(globalThis as unknown as { location: { origin: string } }).location.origin}/settings/email` })
      } catch (e) {
        const code = (e as { code?: string }).code ?? ''
        if (code === 'auth/requires-recent-login') throw new DataError('forbidden', 'For safety, log out and back in, then change it.')
        if (code === 'auth/invalid-email') throw new DataError('bad_request', 'That doesn’t look like an email address.')
        if (code === 'auth/email-already-in-use') throw new DataError('conflict', 'Another account already uses that email.')
        throw new DataError('internal', 'We couldn’t send the link just now. Try again in a moment.')
      }
    },
    async signOut() {
      await (opts.signOut ?? (async () => {
        const { signOut } = await import('firebase/auth')
        await signOut(auth)
      }))()
    },
    async deleteAccount() {
      await api('DELETE', '/account')
      await (opts.signOut ?? (async () => {
        const { signOut } = await import('firebase/auth')
        await signOut(auth)
      }))()
    },
    async shareBoardKey() {
      const { board } = await api<{ board: string }>('POST', '/share/ids')
      return board.replace(/^friends-/, '')
    },
    // ---- end WS-LAUNCH ----
  }
  return client
}

const DEFAULT_SPRITE: UserDoc['sprite'] = {
  skin: '#e0a878', hair: '#4a2a17', hairLong: false, top: '#ffc94a', bottom: '#26324f', shoes: '#f5f0e6',
}
