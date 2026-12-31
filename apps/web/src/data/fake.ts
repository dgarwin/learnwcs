// In-memory DataClient over the seed world. Screens are built and tested
// against it; it follows the same rules the real back end will (handles are
// unique, friendships are two-sided and idempotent, nearby stores a geohash
// only, and every item is a drill: older videos, songs and notes never show).
import { fakeSession } from './fakeSession.ts'
import {
  AddFriendReq as AddFriendReqSchema, AdminEventReq as AdminEventReqSchema, DISCOVER_LIMIT, SEED, STARTER, STARTER_DRILLS, STARTER_OWNER, TOP_DRILLS, starterPick, eventTime, geo, srs, drillNotes, SettingsDoc as SettingsDocSchema, backoff, checkinId, friendshipId, geohash, isPublicCircuit, isPublicItem, LOCAL_RADIUS_M, allStarterCircuits, scoring, starterCircuitIds, TOM_HANDLE, TOM_ITEM, TOM_UID, tomItem, tomUser,
} from '@8bit/shared'
import { asDrill, asLibraryItem } from './drill.ts'
import { SmartPickReq as SmartPickReqSchema, inDiscover, wordFilters, type SmartPickDoc } from '@8bit/shared'
import type { ApiKeyInfo, ShareDoc,
  AddFriendReq, AssessmentDoc, CheckinReq, CircuitDoc, EventDoc, ItemDoc, LeaderboardDoc, LibraryDoc, LocationDoc, NearbyReq, NearbyRes, OwnerRef, StarterReq,
  PublicProfile, ReportReq, SessionDoc, SettingsDoc, UserDoc, WithId,
} from '@8bit/shared'
import {
  DataError, type BoardScope, type CircuitInput, type DataClient, type FeedEntry, type ItemInput, type LibraryEntry,
  type ProfilePatch, type World, type WorldNode,
} from './client.ts'
import type { EventNight, SocialExtras } from '../features/social/types.ts'

type Seed = typeof SEED

const { checkinSlot, CHECKIN_AFTER_END_MS, currentOccurrence } = eventTime
const { distanceM, GEOFENCE_M, neighbours } = geo

export interface FakeOptions {
  /** The clock. Defaults to the seed's "now", so screens look the same every run. */
  now?: () => Date
  /** Start with no profile, as a brand-new visitor before onboarding. */
  /** A visitor with no dancer yet (signing up). Default: localStorage 8bit.fakeNew === '1'. */
  newUser?: boolean
  /** Simulated latency in ms. */
  latency?: number
  /** WS-LAUNCH: sign in as a moderator (custom claim admin: true). Default: localStorage 8bit.fakeAdmin === '1'. */
  admin?: boolean
}

const NEARBY_TTL_MS = 3 * 3600_000

export function createFakeClient(opts: FakeOptions = {}): DataClient & SocialExtras & { db: Seed; uid: string } {
  const db: Seed = structuredClone(SEED)
  // Smart training: what was asked and given, and skip counts (the API keeps these in smartPicks / smartSkips).
  const smartPicks: Record<string, SmartPickDoc> = {}
  const smartSkipCounts: Record<string, number> = {}
  const now = opts.now ?? (() => new Date(SEED.now))
  const uid = SEED.me
  fakeSession.signedOut = false
  fakeSession.email = 'you@example.com'
  const newUser = opts.newUser ?? (typeof localStorage !== 'undefined' && localStorage.getItem('8bit.fakeNew') === '1')
  if (newUser) {
    const h = db.users[uid].handle
    delete (db.users as Record<string, UserDoc>)[uid]
    delete (db.handles as Record<string, unknown>)[h]
  }
  let counter = 0
  const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}`
  const iso = () => now().toISOString()
  const apiKeys = new Map<string, ApiKeyInfo>()
  const wait = <T>(v: T): Promise<T> =>
    opts.latency ? new Promise((r) => setTimeout(() => r(v), opts.latency)) : Promise.resolve(v)

  const withId = <T>(id: string, doc: T): WithId<T> => ({ ...structuredClone(doc), id })
  const requireMe = (): UserDoc => {
    const u = db.users[uid]
    if (!u) throw new DataError('unauthenticated', 'no profile yet')
    return u
  }
  const isFriend = (a: string, b: string) => a !== b && friendshipId(a, b) in db.friendships
  const friendIds = (of: string) =>
    Object.values(db.friendships).flatMap((f) => (f.a === of ? [f.b] : f.b === of ? [f.a] : []))
  // Drills only (an old video with a link we can show counts: data/drill.ts); songs and notes are never shown.
  // As the rules: public ones, and my own.
  const canSeeItem = (it: ItemDoc) => !!asLibraryItem(it) && (isPublicItem(it) || (it.owner.kind === 'user' && it.owner.id === uid))

  // As the rules: my own circuits, public ones (and events' published ones),
  // and the starter circuits (a coach's, published) for everyone.
  const starterCircuits = new Set<string>(STARTER.circuits)
  const canSeeCircuit = (c: CircuitDoc, id: string) =>
    (c.owner.kind === 'user' && c.owner.id === uid) ||
    isPublicCircuit(c) || (c.published && starterCircuits.has(id) && db.users[c.owner.id]?.coach === true)
  const newestFirst = <T extends { id: string; createdAt: string }>(a: T, b: T) =>
    b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)

  const publicProfile = (id: string, u: UserDoc): PublicProfile => {
    const counts = { drill: 0 }
    for (const it of Object.values(db.items)) if (it.owner.kind === 'user' && it.owner.id === id && isPublicItem(it) && it.type === 'drill') counts.drill++
    const { handle, displayName, role, sprite, catchphrase, studio, homeScene, move } = u
    return { uid: id, handle, displayName, role, sprite, catchphrase, studio, homeScene, ...(move ? { move } : {}), counts }
  }
  const uidOfHandle = (h: string) => db.handles[h]?.uid

  const libraryEntry = (refId: string, l: LibraryDoc): LibraryEntry => ({
    ...withId(refId, l),
    item: l.kind === 'item' && db.items[l.id] ? asLibraryItem(withId(l.id, db.items[l.id])) ?? undefined : undefined,
    circuit: l.kind === 'circuit' && db.circuits[l.id] ? withId(l.id, db.circuits[l.id]) : undefined,
  })
  const myDays = () => {
    const out: Record<string, (typeof db.days)[string]> = {}
    for (const [k, d] of Object.entries(db.days)) if (k.startsWith(`${uid}/`)) out[k.slice(uid.length + 1)] = d
    return out
  }
  // WS-LAUNCH: the moderator claim, for /admin/reports.
  const isAdmin = opts.admin ?? (typeof localStorage !== 'undefined' && localStorage.getItem('8bit.fakeAdmin') === '1')
  const requireAdmin = () => {
    requireMe()
    if (!isAdmin) throw new DataError('forbidden', 'this page is for the moderators')
  }
  const lastOpen = () => db.reminderState[uid]?.lastOpenAt ?? SEED.now
  // POST /me/starter's marker (users/{uid}/private/starter in Firestore).
  let starterDone = false
  const addLibrary = (kind: LibraryDoc['kind'], id: string) => {
    const key = `${uid}/${id}`
    if (!db.library[key]) db.library[key] = { kind, id, tags: [], savedAt: iso() }
  }

  const client: DataClient & SocialExtras & { db: Seed; uid: string } = {
    db,
    uid,

    async me() {
      return wait(db.users[uid] && !fakeSession.signedOut ? withId(uid, db.users[uid]) : null)
    },
    async saveMe(patch: ProfilePatch & { handle?: string }) {
      const prev = db.users[uid]
      if (!prev) {
        if (!patch.handle || uidOfHandle(patch.handle) !== uid) throw new DataError('bad_request', 'claim a handle first')
      }
      const next: UserDoc = {
        handle: prev?.handle ?? patch.handle!,
        displayName: patch.displayName ?? prev?.displayName ?? patch.handle!,
        role: patch.role ?? prev?.role ?? 'both',
        sprite: patch.sprite ?? prev?.sprite ?? SEED.users.u_me.sprite,
        catchphrase: patch.catchphrase ?? prev?.catchphrase ?? '',
        studio: patch.studio ?? prev?.studio ?? { room: 'den' },
        homeScene: patch.homeScene ?? prev?.homeScene ?? 'dc',
        createdAt: prev?.createdAt ?? iso(),
        ...((patch.move ?? prev?.move) ? { move: patch.move ?? prev?.move } : {}),
        ...((patch.focus ?? prev?.focus) ? { focus: patch.focus ?? prev?.focus } : {}),
        ...((patch.level ?? prev?.level) ? { level: patch.level ?? prev?.level } : {}),
        // An empty list clears them.
        ...((patch.links ?? prev?.links)?.length ? { links: patch.links ?? prev?.links } : {}),
        // Admin-set: kept as it is, never set from the client.
        ...(prev?.coach !== undefined ? { coach: prev.coach } : {}),
      }
      ;(db.users as Record<string, UserDoc>)[uid] = next
      return wait(withId(uid, next))
    },
    async claimHandle(handle) {
      const owner = uidOfHandle(handle)
      if (owner && owner !== uid) throw new DataError('conflict', 'that handle is taken')
      db.handles[handle] = { uid }
      return wait({ handle })
    },
    // As the api: once, after the profile exists; only what is there.
    async addStarter(req: StarterReq = {}) {
      requireMe()
      const all = allStarterCircuits()
      if (req.collections?.some((id) => !all[id])) throw new DataError('bad_request', 'not a starter collection')
      if (req.drills?.some((id) => !STARTER_DRILLS.some((d) => d.id === id))) throw new DataError('bad_request', 'not a starter drill')
      if (starterDone) return wait({ added: false, items: 0, circuits: 0 })
      const picked = req.drills ? starterPick(req.collections ?? [], req.drills) : starterPick(req.collections ?? starterCircuitIds(req.level))
      // Written from the code, as the api does (the level circuits are placeholder content).
      const levels = allStarterCircuits()
      for (const id of picked.circuits) if (!db.circuits[id] && levels[id]) (db.circuits as Record<string, CircuitDoc>)[id] = structuredClone(levels[id])
      const items = picked.items.filter((id) => db.items[id])
      const circuits = picked.circuits.filter((id) => db.circuits[id])
      if (items.length + circuits.length === 0) return wait({ added: false, items: 0, circuits: 0 })
      for (const id of items) addLibrary('item', id)
      for (const id of circuits) addLibrary('circuit', id)
      starterDone = true
      return wait({ added: true, items: items.length, circuits: circuits.length })
    },
    async profile(handle) {
      const id = uidOfHandle(handle)
      return wait(id && db.users[id] ? publicProfile(id, db.users[id]) : null)
    },
    async user(id) {
      return wait(db.users[id] ? withId(id, db.users[id]) : null)
    },
    async friends() {
      return wait(friendIds(uid).filter((f) => db.users[f]).map((f) => withId(f, db.users[f])))
    },
    // As the api: Tom (and his MySpace link) written when missing, then the friendship, once.
    async addFirstFriend() {
      requireMe()
      db.users[TOM_UID] ??= tomUser()
      db.handles[TOM_HANDLE] ??= { uid: TOM_UID }
      db.items[TOM_ITEM] ??= tomItem()
      const id = friendshipId(uid, TOM_UID)
      const created = !(id in db.friendships)
      if (created) {
        const [a, b] = uid < TOM_UID ? [uid, TOM_UID] : [TOM_UID, uid]
        db.friendships[id] = { a, b, via: 'link', createdAt: iso() }
      }
      return wait({ friendshipId: id, friend: publicProfile(TOM_UID, db.users[TOM_UID]), created })
    },
    async addFriend(req: AddFriendReq) {
      AddFriendReqSchema.parse(req)
      requireMe()
      const other = req.handle ? uidOfHandle(req.handle) : req.code ? uidOfHandle(req.code.toLowerCase()) : undefined
      if (!other || !db.users[other]) throw new DataError('not_found', 'no one with that handle')
      if (other === uid) throw new DataError('bad_request', 'you cannot befriend yourself')
      const id = friendshipId(uid, other)
      const created = !(id in db.friendships)
      if (created) {
        const [a, b] = uid < other ? [uid, other] : [other, uid]
        db.friendships[id] = { a, b, via: req.via, createdAt: iso() }
      }
      return wait({ friendshipId: id, friend: publicProfile(other, db.users[other]), created })
    },

    async world(): Promise<World> {
      // Nodes come in the order they joined your world (you first, then by
      // friendship or place date), so the map's layout never moves anyone
      // already there when someone new arrives. Coaches carry coach: true.
      const me = requireMe()
      // The same window as "Since last time" (and the Firestore client's world()).
      const since = Date.parse(lastOpen()) - 86_400_000
      const newFrom = new Set(
        Object.values(db.items).filter((i) => Date.parse(i.createdAt) > since).map((i) => i.owner.id),
      )
      const node = (id: string, u: UserDoc): WorldNode => ({
        id, kind: id === uid ? 'me' : u.coach === true ? 'coach' : 'friend', name: id === uid ? 'You' : u.displayName,
        sprite: u.sprite, ...(u.move ? { move: u.move } : {}), ref: { kind: 'user', id }, scene: u.homeScene, isNew: newFrom.has(id),
      })
      const joined: { at: string; node: WorldNode }[] = []
      for (const f of Object.values(db.friendships)) {
        const other = f.a === uid ? f.b : f.b === uid ? f.a : null
        if (other && db.users[other]) joined.push({ at: f.createdAt, node: node(other, db.users[other]) })
      }
      for (const [key, p] of Object.entries(db.places)) {
        const [owner, ev] = key.split('/')
        if (owner !== uid || !db.events[ev]) continue
        const e = db.events[ev]
        joined.push({ at: p.addedAt, node: { id: ev, kind: 'event', name: e.name, sprite: e.sprite, ref: { kind: 'event', id: ev }, scene: e.scene, isNew: newFrom.has(ev) } })
      }
      joined.sort((x, y) => x.at.localeCompare(y.at) || x.node.id.localeCompare(y.node.id))
      const nodes: WorldNode[] = [node(uid, me), ...joined.map((j) => j.node)]
      const inWorld = new Set(nodes.map((n) => n.id))
      const edges = Object.values(db.friendships)
        .filter((f) => inWorld.has(f.a) && inWorld.has(f.b))
        .map((f) => ({ from: f.a, to: f.b }))
      for (const n of nodes) if (n.kind === 'event') edges.push({ from: uid, to: n.id })
      return wait({ nodes, edges })
    },
    async worldExtras() {
      // The fake world() already has both; here they are again, as the api would give them.
      const w = await client.world()
      return { edges: w.edges.filter((e) => !w.nodes.some((n) => n.kind === 'event' && n.id === e.to)), fresh: w.nodes.filter((n) => n.isNew).map((n) => n.id) }
    },
    async sinceLastTime() {
      requireMe()
      const since = Date.parse(lastOpen()) - 86_400_000
      const out: FeedEntry[] = []
      const who = (ref: OwnerRef) => {
        if (ref.kind === 'user') {
          const u = db.users[ref.id]
          return { name: u?.displayName ?? 'Someone', sprite: u?.sprite, ref }
        }
        const e = db.events[ref.id]
        return { name: e?.name ?? 'An event', sprite: e?.sprite, ref }
      }
      const href = (ref: OwnerRef) => (ref.kind === 'user' ? `/s/${ref.id}` : `/e/${ref.id}`)
      for (const [id, it] of Object.entries(db.items)) {
        if (it.owner.id === uid || Date.parse(it.createdAt) < since || !canSeeItem(it)) continue
        if (it.owner.kind === 'user' && !isFriend(uid, it.owner.id)) continue
        out.push({ id, kind: 'item', at: it.createdAt, who: who(it.owner), text: `added “${it.title}”`, href: href(it.owner) })
      }
      return wait(out.sort((a, b) => b.at.localeCompare(a.at)))
    },
    async event(id) {
      return wait(db.events[id] ? withId(id, db.events[id]) : null)
    },
    // As the api: the nearest event within LOCAL_RADIUS_M joins your places and sets your home scene.
    async dances() {
      requireMe()
      return wait(Object.entries(db.events)
        .map(([id, e]) => ({ id, name: e.name, venue: e.venue, scene: e.scene, geohash4: e.geo.geohash.slice(0, 4) }))
        .sort((a, b) => a.name.localeCompare(b.name)))
    },
    async myLocation() {
      requireMe()
      return wait(db.locations[uid] ? { ...db.locations[uid] } : null)
    },
    async setLocation(loc) {
      requireMe()
      const doc: LocationDoc = { geohash4: loc.geohash4, label: loc.label.slice(0, 60), setAt: iso() }
      db.locations[uid] = doc
      return wait({ ...doc })
    },
    async clearLocation() {
      requireMe()
      delete db.locations[uid]
      return wait(undefined)
    },
    async findLocalDance(at) {
      const me = requireMe()
      let best: [string, EventDoc, number] | null = null
      for (const [id, e] of Object.entries(db.events)) {
        const m = geo.distanceM(at, e.geo)
        if (!best || m < best[2]) best = [id, e, m]
      }
      if (!best || best[2] > LOCAL_RADIUS_M) {
        return wait({ found: null, scene: null, nearest: best ? { name: best[1].name, km: Math.round(best[2] / 1000) } : null })
      }
      const [eventId, event] = best
      const key = `${uid}/${eventId}`
      const created = !(key in db.places)
      if (created) db.places[key] = { addedAt: iso(), via: 'nearby' }
      me.homeScene = event.scene
      return wait({ found: { eventId, event: structuredClone(event), created }, scene: event.scene, nearest: null })
    },
    async addPlace(code) {
      requireMe()
      const found = Object.entries(db.events).find(([, e]) => e.code === code)
      if (!found) throw new DataError('not_found', 'no event with that code')
      const [eventId, event] = found
      const key = `${uid}/${eventId}`
      const created = !(key in db.places)
      if (created) db.places[key] = { addedAt: iso(), via: 'qr' }
      return wait({ eventId, event: structuredClone(event), created })
    },

    async items(owner) {
      const out = Object.entries(db.items)
        .filter(([, it]) => it.owner.kind === owner.kind && it.owner.id === owner.id && canSeeItem(it))
        .map(([id, it]) => asLibraryItem(withId(id, it))!)
        .sort(newestFirst)
      return wait(out)
    },
    async item(id) {
      const it = db.items[id]
      return wait(it && canSeeItem(it) ? asLibraryItem(withId(id, it)) : null)
    },
    async saveItem(input: ItemInput, itemId?: string) {
      requireMe()
      const id = itemId ?? newId('it')
      const prev = db.items[id]
      if (prev && (prev.owner.kind !== 'user' || prev.owner.id !== uid)) throw new DataError('forbidden', 'not your item')
      // As the rules: drills and playlists only (an old video becomes a drill when saved); a playlist needs its link.
      const ok = input.type === 'drill' ? !prev || !!asDrill(prev) : input.type === 'playlist' && !!input.url && (!prev || prev.type === 'playlist')
      if (!ok) throw new DataError('forbidden', 'only drills and playlists can be saved')
      const { ownerName: _n, ...rest } = input as ItemInput & { ownerName?: string }
      const name = input.visibility === 'public' && db.users[uid]?.displayName
      const doc: ItemDoc = { ...rest, owner: { kind: 'user', id: uid }, createdAt: prev?.createdAt ?? iso(), ...(name ? { ownerName: name } : {}) }
      db.items[id] = doc
      return wait(withId(id, doc))
    },
    async deleteItem(id) {
      const prev = db.items[id]
      if (!prev) return wait(undefined)
      if (prev.owner.kind !== 'user' || prev.owner.id !== uid) throw new DataError('forbidden', 'not your item')
      delete db.items[id]
      // My own pointer to it goes too (others' entries just stop resolving, as in Firestore).
      delete db.library[`${uid}/${id}`]
      return wait(undefined)
    },
    async deleteCircuit(id) {
      const prev = db.circuits[id]
      if (prev && (prev.owner.kind !== 'user' || prev.owner.id !== uid)) throw new DataError('forbidden', 'not your collection')
      delete db.circuits[id]
      delete db.library[`${uid}/${id}`]
      return wait(undefined)
    },
    async library() {
      const out = Object.entries(db.library)
        .filter(([k]) => k.startsWith(`${uid}/`))
        .map(([k, l]) => libraryEntry(k.slice(uid.length + 1), l))
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      return wait(out)
    },
    async saveToLibrary(kind, id, tags = []) {
      requireMe()
      // Only what you can see, as the rules check (WS-STUDIO block).
      const visible = kind === 'item' ? !!db.items[id] && canSeeItem(db.items[id]) : !!db.circuits[id] && canSeeCircuit(db.circuits[id], id)
      if (!visible) throw new DataError('not_found', `no ${kind} ${id}`)
      const doc: LibraryDoc = { kind, id, tags, savedAt: iso() }
      db.library[`${uid}/${id}`] = doc
      return wait(libraryEntry(id, doc))
    },
    async starInLibrary(refId, starred) {
      const e = db.library[`${uid}/${refId}`]
      if (!e) throw new DataError('not_found', 'not in your library')
      if (starred) e.starred = true
      else delete e.starred
      return wait(undefined)
    },
    async tagInLibrary(refId, tags) {
      const e = db.library[`${uid}/${refId}`]
      if (!e) throw new DataError('not_found', 'not in your library')
      if (tags.length > 10) throw new DataError('bad_request', 'up to 10 tags')
      e.tags = [...tags]
      return wait(undefined)
    },
    async removeFromLibrary(refId) {
      delete db.library[`${uid}/${refId}`]
      return wait(undefined)
    },
    async circuits(owner) {
      const out = Object.entries(db.circuits)
        .filter(([cid, c]) => c.owner.kind === owner.kind && c.owner.id === owner.id && canSeeCircuit(c, cid))
        .map(([id, c]) => withId(id, c))
        .sort(newestFirst)
      return wait(out)
    },
    async discoverDrills() {
      requireMe()
      const out = Object.entries(db.items)
        .filter(([, it]) => inDiscover(it) && it.owner.id !== uid && it.owner.id !== STARTER_OWNER)
        .map(([id, it]) => asDrill(withId(id, it)))
        .filter((it): it is WithId<ItemDoc> => !!it)
        .sort(newestFirst)
      return wait(out.slice(0, DISCOVER_LIMIT))
    },
    async discoverCollections() {
      requireMe()
      const out = Object.entries(db.circuits)
        .filter(([, c]) => c.visibility === 'public' && c.discover === true && c.owner.id !== uid && c.owner.id !== STARTER_OWNER)
        .map(([id, c]) => withId(id, c))
        .sort(newestFirst)
      return wait(out.slice(0, DISCOVER_LIMIT))
    },
    async songTitle(_url: string) {
      // No Spotify here: a stand-in name, so the button has something to show.
      return wait('Practice song')
    },
    async apiKeys() {
      requireMe()
      return wait([...apiKeys].map(([, k]) => k).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    },
    async makeApiKey(name: string) {
      requireMe()
      // A made-up key: the demo has no server to sign in to.
      const key = `wcs_demo${String(apiKeys.size + 1).padStart(28, '0')}`
      const id = [...key].map((ch) => ch.charCodeAt(0).toString(16)).join('').padEnd(64, '0').slice(0, 64)
      const info = { id, name: name.trim(), hint: key.slice(-4), createdAt: now().toISOString() }
      apiKeys.set(id, info)
      return wait({ key, info })
    },
    async revokeApiKey(id: string) {
      requireMe()
      if (!apiKeys.delete(id)) throw new DataError('not_found', 'no such key')
      return wait(undefined)
    },
    async topDrills() {
      requireMe()
      // As the daily count would have it: others' drills in Discover, made-up counts.
      const ids = Object.entries(db.items)
        .filter(([, it]) => it.visibility === 'public' && it.discover === true && it.owner.id !== STARTER_OWNER && it.owner.kind === 'user' && it.owner.id !== uid)
        .map(([id]) => id).sort()
      return wait(ids.slice(0, TOP_DRILLS).map((id, i) => ({ id, copies: 40 - i * 3 })))
    },
    async circuit(id) {
      const c = db.circuits[id]
      return wait(c && canSeeCircuit(c, id) ? withId(id, c) : null)
    },
    async saveCircuit(input: CircuitInput, circuitId?: string) {
      requireMe()
      const id = circuitId ?? newId('ci')
      const prev = db.circuits[id]
      if (prev && prev.owner.id !== uid) throw new DataError('forbidden', 'not your collection')
      const { ownerName: _n, ...rest } = input as CircuitInput & { ownerName?: string }
      const name = input.visibility === 'public' && db.users[uid]?.displayName
      const doc: CircuitDoc = {
        ...rest, owner: { kind: 'user', id: uid }, createdAt: prev?.createdAt ?? iso(),
        totalSec: input.steps.reduce((s, x) => s + x.seconds, 0),
        ...(name ? { ownerName: name } : {}),
      }
      db.circuits[id] = doc
      return wait(withId(id, doc))
    },
    async logSession(s: SessionDoc) {
      requireMe()
      db.sessions[`${uid}/${newId('s')}`] = structuredClone(s)
      const day = scoring.localDay(s.startedAt, s.tz)
      const key = `${uid}/${day}`
      const credit = scoring.creditDay(db.days[key], s.seconds)
      db.days[key] = credit
      db.stats[uid] = { ...scoring.stats28(myDays(), scoring.localDay(now(), s.tz)), updatedAt: iso() }
      return wait({ day, credit: { ...credit } })
    },
    async mySessions() {
      requireMe()
      const out = Object.entries(db.sessions)
        .filter(([k]) => k.startsWith(`${uid}/`))
        .map(([k, s]) => ({ id: k.slice(uid.length + 1), ...structuredClone(s) }))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      return wait(out.slice(0, 200))
    },
    async assessments() {
      requireMe()
      const out: Record<string, AssessmentDoc> = {}
      for (const [k, a] of Object.entries(db.assessments)) if (k.startsWith(`${uid}/`)) out[k.slice(uid.length + 1)] = { ...a }
      return wait(out)
    },
    async assess(itemId, rating, at) {
      requireMe()
      const doc: AssessmentDoc = srs.withRating(db.assessments[`${uid}/${itemId}`], { rating, at })
      db.assessments[`${uid}/${itemId}`] = doc
      return wait(structuredClone(doc))
    },
    async drillNotes(itemId) {
      requireMe()
      return wait(structuredClone(db.drillNotes[`${uid}/${itemId}`]?.notes ?? []))
    },
    async setDrillNote(itemId, at, text) {
      requireMe()
      const notes = drillNotes.withNote(db.drillNotes[`${uid}/${itemId}`]?.notes, at, text)
      db.drillNotes[`${uid}/${itemId}`] = { notes }
      return wait(structuredClone(notes))
    },
    async historyShared() {
      requireMe()
      return wait(db.historyShare?.[uid]?.shared ?? false)
    },
    async setHistoryShared(shared) {
      requireMe()
      db.historyShare = { ...db.historyShare, [uid]: { shared } }
      return wait(undefined)
    },
    async friendHistory(friendUid) {
      requireMe()
      const friends = Object.values(db.friendships).some((f) => (f.a === uid && f.b === friendUid) || (f.b === uid && f.a === friendUid))
      if (!friends || !db.historyShare?.[friendUid]?.shared) return wait(null)
      const out: Record<string, AssessmentDoc> = {}
      for (const [k, a] of Object.entries(db.assessments)) if (k.startsWith(`${friendUid}/`)) out[k.slice(friendUid.length + 1)] = structuredClone(a)
      return wait(out)
    },
    async myStats() {
      requireMe()
      const stats = db.stats[uid] ?? { days28: 0, minutes28: 0, updatedAt: iso() }
      return wait({ stats: { ...stats }, days: structuredClone(myDays()) })
    },
    async leaderboard(scope: BoardScope): Promise<LeaderboardDoc> {
      if (scope === 'local') {
        // As the hourly job builds it, but live: everyone within 100 miles of you.
        requireMe()
        const cells = new Map(Object.entries(db.locations).map(([u, l]) => [u, l.geohash4]))
        if (!cells.has(uid)) return wait({ scope: `local-${uid}`, rows: [], updatedAt: iso() })
        const rows = Object.keys(db.users).filter((id) => db.stats[id] && (db.stats[id].days28 > 0 || db.stats[id].minutes28 > 0)).map((id) => {
          const u = db.users[id]
          return { uid: id, handle: u.handle, displayName: u.displayName, sprite: u.sprite, ...(u.move ? { move: u.move } : {}), days28: db.stats[id].days28, minutes28: db.stats[id].minutes28 }
        })
        return wait({ scope: `local-${uid}`, rows: geo.localBoards(cells, rows, scoring.sortBoard).get(uid) ?? [], updatedAt: iso() })
      }
      if (scope !== 'friends') {
        const b = db.leaderboards[scope]
        return wait(b ? structuredClone(b) : { scope, rows: [], updatedAt: iso() })
      }
      requireMe()
      const rows = [uid, ...friendIds(uid)]
        .filter((id) => db.users[id] && db.stats[id])
        .map((id) => {
          const u = db.users[id]
          return { uid: id, handle: u.handle, displayName: u.displayName, sprite: u.sprite, days28: db.stats[id].days28, minutes28: db.stats[id].minutes28 }
        })
      return wait({ scope: 'friends', rows: scoring.sortBoard(rows), updatedAt: iso() })
    },

    // The same rules as the api: "here" needs the location within 300 m of
    // the venue during the event's hours (an hour's grace each side).
    async checkin(req: CheckinReq) {
      requireMe()
      const e = db.events[req.eventId]
      if (!e) throw new DataError('not_found', 'no such event')
      let slot: { day: string; expiresAt: Date }
      if (req.status === 'here') {
        if (req.lat === undefined || req.lng === undefined) throw new DataError('bad_request', 'share your location once to check in as here')
        const occ = currentOccurrence(e, now())
        if (!occ) throw new DataError('bad_request', `${e.name} is not on right now`)
        if (distanceM({ lat: req.lat, lng: req.lng }, e.geo) > GEOFENCE_M) throw new DataError('bad_request', `you don’t seem to be at ${e.name} yet`)
        slot = { day: occ.day, expiresAt: new Date(occ.end.getTime() + CHECKIN_AFTER_END_MS) }
      } else {
        slot = checkinSlot(e, now())
      }
      const expiresAt = slot.expiresAt.toISOString()
      db.checkins[`${checkinId(req.eventId, slot.day)}/${uid}`] = { status: req.status, expiresAt }
      return wait({ status: req.status, expiresAt })
    },
    async eventNight(eventId): Promise<EventNight> {
      const e = db.events[eventId]
      if (!e) return wait({ eventId, day: '', mine: null, friends: [] })
      const day = checkinSlot(e, now()).day
      const at = (who: string) => {
        const c = db.checkins[`${checkinId(eventId, day)}/${who}`]
        return c && Date.parse(c.expiresAt) > now().getTime() ? c.status : null
      }
      const friends = friendIds(uid).flatMap((f) => {
        const status = at(f)
        return status ? [{ uid: f, status }] : []
      })
      return wait({ eventId, day, mine: db.users[uid] ? at(uid) : null, friends })
    },
    async nearby(): Promise<NearbyRes> {
      requireMe()
      const mine = db.nearby[uid]
      const live = (d?: { expiresAt: string }) => !!d && Date.parse(d.expiresAt) > now().getTime()
      if (!live(mine)) {
        delete db.nearby[uid]
        return wait({ on: false, expiresAt: null, people: [] })
      }
      const cells = new Set([mine.geohash6, ...neighbours(mine.geohash6)])
      const blocked = (id: string) => `${uid}/${id}` in db.blocks || `${id}/${uid}` in db.blocks
      const order = { here: 0, event: 1, close: 2 }
      const people = Object.entries(db.nearby)
        .filter(([id, d]) => id !== uid && live(d) && db.users[id] && !blocked(id) &&
          (cells.has(d.geohash6) || (!!mine.eventId && d.eventId === mine.eventId)))
        .map(([id, d]) => {
          const u = db.users[id]
          const where = mine.eventId && d.eventId === mine.eventId ? 'event' as const : d.geohash6 === mine.geohash6 ? 'here' as const : 'close' as const
          return { uid: id, handle: u.handle, displayName: u.displayName, sprite: u.sprite, catchphrase: u.catchphrase, isFriend: isFriend(uid, id), where }
        })
        .sort((a, b) => order[a.where] - order[b.where] || a.displayName.localeCompare(b.displayName))
      return wait({ on: true, expiresAt: mine.expiresAt, people })
    },
    async setNearby(req: NearbyReq) {
      requireMe()
      if (!req.on) {
        delete db.nearby[uid]
        return client.nearby()
      }
      const geohash6 = geohash.encode(req.lat, req.lng, 6)
      // Checked in "here" tonight at an event in this cell or the next ones?
      const cells = new Set([geohash6, ...neighbours(geohash6)])
      const eventId = Object.entries(db.events).find(([id, e]) => {
        if (!cells.has(e.geo.geohash.slice(0, 6))) return false
        const c = db.checkins[`${checkinId(id, checkinSlot(e, now()).day)}/${uid}`]
        return c?.status === 'here' && Date.parse(c.expiresAt) > now().getTime()
      })?.[0]
      db.nearby[uid] = { geohash6, ...(eventId ? { eventId } : {}), expiresAt: new Date(now().getTime() + NEARBY_TTL_MS).toISOString() }
      return client.nearby()
    },
    async settings() {
      return wait(structuredClone(db.settings[uid] ?? defaultSettings()))
    },
    async saveSettings(patch: Partial<SettingsDoc>) {
      const before = db.settings[uid]
      const parsed = SettingsDocSchema.safeParse({ ...(before ?? defaultSettings()), ...patch })
      if (!parsed.success) throw new DataError('bad_request', parsed.error.issues[0]?.message ?? 'invalid settings')
      const next = parsed.data
      db.settings[uid] = next
      // Like the jobs trigger: turning push on, or changing when, starts a fresh gentle schedule.
      const b = before?.reminders
      const r = next.reminders
      if (r.push && (!b || !b.push || b.time !== r.time || b.tz !== r.tz || b.days.join() !== r.days.join())) {
        db.reminderState[uid] = { ...backoff.onAppOpen(now()), lastOpenAt: db.reminderState[uid]?.lastOpenAt ?? iso() }
      }
      return wait(structuredClone(next))
    },
    async registerPush(token) {
      const s = db.settings[uid] ?? defaultSettings()
      if (!s.pushTokens.includes(token)) s.pushTokens = [...s.pushTokens, token].slice(-10)
      db.settings[uid] = s
      return wait(undefined)
    },
    async report(req: ReportReq) {
      requireMe()
      db.reports[newId('rp')] = { from: uid, targetKind: req.targetKind, targetId: req.id, reason: req.reason, createdAt: iso() }
      if (req.block && req.targetKind === 'user') await client.block(req.id)
      return wait(undefined)
    },

    async share(input, id) {
      const me = requireMe()
      const doc: ShareDoc = { ...input, owner: uid, by: { name: me.displayName, handle: me.handle, sprite: me.sprite, ...(me.move ? { move: me.move } : {}) }, updatedAt: iso() }
      const key = db.shares[id] && db.shares[id].owner !== uid ? newId('sh') : id
      db.shares[key] = doc
      return wait(key)
    },
    async shared(shareId) {
      return wait(db.shares[shareId] ?? null)
    },
    async unshare(shareId) {
      requireMe()
      if (db.shares[shareId]?.owner === uid) delete db.shares[shareId]
      return wait(undefined)
    },

    async smartPick(raw) {
      requireMe()
      const parsed = SmartPickReqSchema.safeParse(raw)
      if (!parsed.success) throw new DataError('bad_request', parsed.error.issues[0]?.message ?? 'invalid pick')
      const req = parsed.data
      if (req.mode === 'start') {
        const kept = { filters: req.filters, shown: req.shown, given: req.given, startedAt: iso() }
        const had = req.pickId ? smartPicks[req.pickId] : undefined
        if (req.pickId && had?.uid === uid) {
          Object.assign(had, kept)
          return wait({ pickId: req.pickId, filters: req.filters })
        }
        const pickId = newId('pick')
        smartPicks[pickId] = { uid, source: req.source, ...kept, at: iso() }
        return wait({ pickId, filters: req.filters })
      }
      // No model here: the word match, as the API does without one.
      const pickId = newId('pick')
      const filled = wordFilters(req.ask, req.tags)
      smartPicks[pickId] = { uid, source: req.source, ask: req.ask, filled, how: 'words', at: iso() }
      return wait({ pickId, filters: filled, how: 'words' as const })
    },
    async smartSkip(req) {
      requireMe()
      smartSkipCounts[req.id] = (smartSkipCounts[req.id] ?? 0) + 1
      const pick = req.pickId ? smartPicks[req.pickId] : undefined
      if (pick && pick.uid === uid) pick.skipped = [...new Set([...(pick.skipped ?? []), req.id])]
      return wait(undefined)
    },
    async smartSkips() {
      requireMe()
      return wait({ ...smartSkipCounts })
    },

    async reportBug(req) {
      requireMe()
      const text = req.text.trim()
      if (!text) throw new DataError('bad_request', 'say what happened')
      db.bugReports[newId('bug')] = { from: uid, text, context: req.context, createdAt: iso() }
      return wait(undefined)
    },

    // ---- WS-LAUNCH: as the api does (routes/blocks.ts, admin.ts, account.ts, share.ts) ----
    async blocked() {
      requireMe()
      const out = Object.entries(db.blocks)
        .filter(([k]) => k.startsWith(`${uid}/`))
        .map(([k, b]) => {
          const id = k.slice(uid.length + 1)
          const u = db.users[id]
          return { uid: id, handle: u?.handle ?? '', displayName: u?.displayName ?? 'A dancer who left', sprite: u?.sprite, blockedAt: b.createdAt }
        })
      return wait(out.sort((a, b) => b.blockedAt.localeCompare(a.blockedAt) || a.uid.localeCompare(b.uid)))
    },
    async block(other) {
      requireMe()
      if (other === uid) throw new DataError('bad_request', 'you cannot block yourself')
      db.blocks[`${uid}/${other}`] = { createdAt: iso() }
      delete (db.friendships as Record<string, unknown>)[friendshipId(uid, other)]
      return wait(undefined)
    },
    async unblock(other) {
      requireMe()
      delete (db.blocks as Record<string, unknown>)[`${uid}/${other}`]
      return wait(undefined)
    },
    async adminEvents() {
      requireAdmin()
      return wait(Object.entries(db.events).map(([id, e]) => ({ id, ...structuredClone(e) })).sort((a, b) => a.name.localeCompare(b.name)))
    },
    async saveEvent(req) {
      requireAdmin()
      const { id, lat, lng, ...rest } = AdminEventReqSchema.parse(req)
      if (Object.entries(db.events).some(([k, e]) => e.code === rest.code && k !== id)) throw new DataError('conflict', 'another dance already has that poster code')
      if (id && !db.events[id]) throw new DataError('not_found', 'no dance with that id')
      const key = id ?? newId('ev')
      const prev = db.events[key]
      const doc: EventDoc = { ...rest, geo: { lat, lng, geohash: geohash.encode(lat, lng, 6) }, ...(prev?.sprite ? { sprite: prev.sprite } : {}) }
      db.events[key] = doc
      return wait({ id: key, ...structuredClone(doc) })
    },
    async adminPeople(q) {
      requireAdmin()
      const query = q.trim().toLowerCase().replace(/^@/, '')
      const people = Object.entries(db.users)
        .filter(([, u]) => !query || u.handle.startsWith(query))
        .sort(([, a], [, b]) => (query ? a.handle.localeCompare(b.handle) : b.createdAt.localeCompare(a.createdAt)))
        .slice(0, 20)
        .map(([uid, u]) => ({ uid, handle: u.handle, displayName: u.displayName, homeScene: u.homeScene, coach: u.coach === true }))
      return wait(people)
    },
    async setCoach(id, coach) {
      requireAdmin()
      const u = db.users[id]
      if (!u) throw new DataError('not_found', 'no dancer with that id')
      if (coach) u.coach = true
      else delete u.coach
      return wait(undefined)
    },
    async adminReports() {
      requireAdmin()
      const label = (kind: string, id: string) => {
        if (kind === 'user') return db.users[id] ? { label: `${db.users[id].displayName} (@${db.users[id].handle})` } : undefined
        if (kind === 'event') return db.events[id] ? { label: db.events[id].name } : undefined
        if (kind === 'item') {
          const it = db.items[id]
          if (!it) return undefined
          const owner = it.owner.kind === 'user' ? db.users[it.owner.id]?.handle : it.owner.id
          return { label: `${it.type}: ${it.title}`, owner: owner ? `@${owner}` : undefined, url: it.url, text: it.text }
        }
        const ci = db.circuits[id]
        return ci ? { label: `collection: ${ci.name}`, owner: ci.owner.kind === 'user' ? `@${db.users[ci.owner.id]?.handle}` : ci.owner.id } : undefined
      }
      const out = Object.entries(db.reports).map(([id, r]) => {
        const target = label(r.targetKind, r.targetId)
        return {
          id, from: { uid: r.from, handle: db.users[r.from]?.handle }, targetKind: r.targetKind, targetId: r.targetId,
          reason: r.reason, createdAt: r.createdAt, target, canHide: !!target && (r.targetKind === 'item' || r.targetKind === 'circuit'),
        }
      })
      return wait(out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)))
    },
    async resolveReport(reportId, action) {
      requireAdmin()
      const r = db.reports[reportId]
      if (!r) throw new DataError('not_found', 'that report is already closed')
      if (action === 'hide') {
        if (r.targetKind === 'item') delete (db.items as Record<string, unknown>)[r.targetId]
        else if (r.targetKind === 'circuit') delete (db.circuits as Record<string, unknown>)[r.targetId]
        else throw new DataError('bad_request', 'hide works on items and collections')
      }
      delete (db.reports as Record<string, unknown>)[reportId]
      return wait(undefined)
    },
    async adminBugs() {
      requireAdmin()
      const out = Object.entries(db.bugReports).map(([id, b]) => ({ id, ...b, ...(db.users[b.from] ? { handle: db.users[b.from].handle } : {}) }))
      return wait(out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)))
    },
    async closeBug(bugId) {
      requireAdmin()
      delete (db.bugReports as Record<string, unknown>)[bugId]
      return wait(undefined)
    },
    async account() {
      return wait({ email: fakeSession.email, via: fakeSession.email ? 'email' : 'guest' } as const)
    },
    async changeEmail(email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DataError('bad_request', 'That doesn’t look like an email address.')
      // The fake has no inbox: the link is "tapped" at once.
      fakeSession.email = email
      return wait(undefined)
    },
    async signOut() {
      fakeSession.signedOut = true
      return wait(undefined)
    },
    async deleteAccount() {
      const me = requireMe()
      const drop = (rec: Record<string, unknown>, keep: (k: string, v: never) => boolean) => {
        for (const [k, v] of Object.entries(rec)) if (!keep(k, v as never)) delete rec[k]
      }
      drop(db.items as Record<string, unknown>, (_k, it: ItemDoc) => !(it.owner.kind === 'user' && it.owner.id === uid))
      drop(db.circuits as Record<string, unknown>, (_k, c: CircuitDoc) => !(c.owner.kind === 'user' && c.owner.id === uid))
      drop(db.friendships as Record<string, unknown>, (_k, f: { a: string; b: string }) => f.a !== uid && f.b !== uid)
      drop(db.pokes as Record<string, unknown>, (_k, p: { from: string; to: string }) => p.from !== uid && p.to !== uid)
      drop(db.bugReports as Record<string, unknown>, (_k, b: { from: string }) => b.from !== uid)
      drop(db.shares as Record<string, unknown>, (_k, s: { owner: string }) => s.owner !== uid)
      for (const rec of [db.library, db.sessions, db.days, db.places, db.blocks] as Record<string, unknown>[]) {
        drop(rec, (k) => !k.startsWith(`${uid}/`))
      }
      for (const rec of [db.settings, db.reminderState, db.stats, db.nearby] as Record<string, unknown>[]) delete rec[uid]
      delete (db.handles as Record<string, unknown>)[me.handle]
      delete (db.users as Record<string, unknown>)[uid]
      return wait(undefined)
    },
    async shareBoardKey() {
      requireMe()
      // The og memory store knows this one (services/og DEMO_SHARE_IDS).
      return wait(uid === 'u_me' ? 'sbdemo00000000000000000000000000me' : `sbdemo${uid}`)
    },
    // ---- end WS-LAUNCH ----
  }
  return client
}

function defaultSettings(): SettingsDoc {
  return {
    pushTokens: [], locationConsent: false,
    reminders: { push: false, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], time: '18:30', tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
  }
}
