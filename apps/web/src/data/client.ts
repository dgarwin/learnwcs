// The one interface screens use for data (TECH_DESIGN.md section 5). There is
// an in-memory fake (fake.ts) for building screens and tests, and a Firestore
// implementation (WS-BE-CORE). Screens never import Firebase directly.
//
// Every method returns types from @8bit/shared. Failures throw DataError.
import type { SmartPickReq, SmartPickRes, SmartSkipReq } from '@8bit/shared'
import type { AdminBug, AdminEvent, AdminEventReq, AdminPerson, ApiKeyInfo, BugReq, MakeApiKeyRes, ShareDoc, Assessment, AssessmentDoc, DrillNote, LocalRes, LocationDoc, DanceMove } from '@8bit/shared'
import type {
  AddFriendReq, AddFriendRes, AddPlaceRes, ApiErrorCode, CheckinReq, CheckinRes, CircuitDoc, DayDoc,
  EventDoc, ItemDoc, LeaderboardDoc, LibraryDoc, NearbyReq, NearbyRes, OwnerRef, PublicProfile,
  DiscoverTopDoc, ReportReq, SessionDoc, SettingsDoc, SpriteLook, StarterReq, StarterRes, StatsDoc, UserDoc, WithId,
} from '@8bit/shared'

export interface Account {
  email: string | null
  /** google: the email comes from your Google account. email: you sign in with a link to it. guest: no email yet. */
  via: 'google' | 'email' | 'guest'
}

export class DataError extends Error {
  readonly code: ApiErrorCode
  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'DataError'
  }
}

/** A place on the world map (S10). Positions are the map's job, not the data's. */
export interface WorldNode {
  id: string
  kind: 'me' | 'friend' | 'coach' | 'event' | 'metro'
  name: string
  /** For people and events with a mascot. */
  sprite?: SpriteLook
  /** A person's dance move, done beside their house on the map. */
  move?: DanceMove
  /** users/{uid} for people, events/{id} for events. */
  ref: OwnerRef | null
  scene: string
  /** Something new there since your last visit. */
  isNew: boolean
}

export interface WorldEdge {
  from: string
  to: string
}

export interface World {
  nodes: WorldNode[]
  /** Who is friends with whom among the nodes: roads are built from these. */
  edges: WorldEdge[]
}

/**
 * What the map adds once it's drawn: the roads between friends (null when
 * they can't be had, so roads stay running from you) and who added something
 * since last time. Kept apart from world() so the map never waits on them.
 */
export interface WorldExtras {
  edges: WorldEdge[] | null
  fresh: string[]
}

/** The world with its extras: their roads (plus yours to each place) and the "new" marks. */
export function withExtras(w: World, x: WorldExtras | undefined): World {
  if (!x) return w
  const fresh = new Set(x.fresh)
  const nodes = w.nodes.map((n) => (fresh.has(n.id) && !n.isNew ? { ...n, isNew: true } : n))
  if (!x.edges) return { nodes, edges: w.edges }
  const ids = new Set(nodes.map((n) => n.id))
  const me = nodes.find((n) => n.kind === 'me')?.id
  const edges = x.edges.filter((e) => ids.has(e.from) && ids.has(e.to))
  if (me) for (const n of nodes) if (n.kind === 'event') edges.push({ from: me, to: n.id })
  return { nodes, edges }
}

/** One line under "Since last time" on Home (J5). Always about something new, never about missed days. */
export interface FeedEntry {
  id: string
  kind: 'item' | 'circuit' | 'friend' | 'event'
  at: string
  who: { name: string; sprite?: SpriteLook; ref: OwnerRef }
  text: string
  /** Where tapping it goes, e.g. /s/u_maya or /e/ev_bop. */
  href: string
}

export interface LibraryEntry extends WithId<LibraryDoc> {
  item?: WithId<ItemDoc>
  circuit?: WithId<CircuitDoc>
}

export interface MyProgress {
  stats: StatsDoc
  /** yyyy-mm-dd → that day's credit, for the calendar and the weekly bars. */
  days: Record<string, DayDoc>
}

/** One friend's check-in for an event night. */
export interface NightCheckin {
  uid: string
  status: import('@8bit/shared').CheckinStatus
}

/** An event's night: the local day check-ins are filed under, mine, and my friends'. */
export interface EventNight {
  eventId: string
  day: string
  mine: import('@8bit/shared').CheckinStatus | null
  friends: NightCheckin[]
}

export type BoardScope = 'friends' | 'local' | 'global' | `scene:${string}`

/** A dance we know, as Settings › Location lists them. */
export interface Dance {
  id: string
  name: string
  venue: string
  scene: string
  geohash4: string
}

/** Fields the client may set when creating or editing its own profile. */
export type ProfilePatch = Partial<Omit<UserDoc, 'handle' | 'createdAt'>>

/** Fields the client sets on an item; the owner and createdAt are filled in. */
export type ItemInput = Omit<ItemDoc, 'owner' | 'createdAt' | 'ownerName'>
export type CircuitInput = Omit<CircuitDoc, 'owner' | 'createdAt' | 'totalSec' | 'ownerName'>
/** What a share link carries; who shared it and when are filled in. */
export type ShareInput = Omit<ShareDoc, 'owner' | 'by' | 'updatedAt'>

// ---- WS-LAUNCH: blocks, moderation, account, share ids ----
/** Someone I blocked, as the Blocked list in settings shows them. */
export interface BlockedPerson {
  uid: string
  handle: string
  displayName: string
  sprite?: SpriteLook
  blockedAt: string
}
/** One open report in the moderators' list (/admin/reports). */
export interface AdminReport {
  id: string
  from: { uid: string; handle?: string }
  targetKind: ReportReq['targetKind']
  targetId: string
  reason: string
  createdAt: string
  /** What it points at; missing when that is already gone. */
  target?: { label: string; owner?: string; url?: string; text?: string }
  /** Hide works on items and circuits. */
  canHide: boolean
}
export type ReportAction = 'dismiss' | 'hide'
// ---- end WS-LAUNCH ----

export interface DataClient {
  // ---- me and people ----
  /** The signed-in user's profile, or null before onboarding saves one. */
  me(): Promise<WithId<UserDoc> | null>
  /** Creates or updates my profile. The first save needs a claimed handle. */
  saveMe(patch: ProfilePatch & { handle?: string }): Promise<WithId<UserDoc>>
  claimHandle(handle: string): Promise<{ handle: string }>
  /**
   * Once, right after the first profile save: the starter drills and circuits
   * go into my library (POST /me/starter).
   * Idempotent: later calls add nothing.
   */
  /** The starter collections picked at sign-up (STARTER_CATALOG ids) and their drills. */
  addStarter(req?: StarterReq): Promise<StarterRes>
  /** Tom, everyone's first friend: written if missing, then the friendship, once. */
  addFirstFriend(): Promise<AddFriendRes>
  /** Your local dance from where the phone is, once: the nearest event goes in your places and sets your home scene. The position is not kept. */
  findLocalDance(at: { lat: number; lng: number }): Promise<LocalRes>
  /** The dances we know (for Settings › Location: "near a dance"), A to Z. */
  dances(): Promise<Dance[]>
  /** Where you are for the Local board (opt in): a 4-character geohash, or null. */
  myLocation(): Promise<LocationDoc | null>
  setLocation(loc: Pick<LocationDoc, 'geohash4' | 'label'>): Promise<LocationDoc>
  clearLocation(): Promise<void>
  profile(handle: string): Promise<PublicProfile | null>
  user(uid: string): Promise<WithId<UserDoc> | null>
  friends(): Promise<WithId<UserDoc>[]>
  addFriend(req: AddFriendReq): Promise<AddFriendRes>

  // ---- the world ----
  /** People and places, quickly: roads from you to each, and nobody marked new yet (see worldExtras). */
  world(): Promise<World>
  worldExtras(): Promise<WorldExtras>
  sinceLastTime(): Promise<FeedEntry[]>
  event(eventId: string): Promise<WithId<EventDoc> | null>
  addPlace(eventCode: string): Promise<AddPlaceRes>

  // ---- content ----
  items(owner: OwnerRef): Promise<WithId<ItemDoc>[]>
  item(itemId: string): Promise<WithId<ItemDoc> | null>
  saveItem(input: ItemInput, itemId?: string): Promise<WithId<ItemDoc>>
  deleteItem(itemId: string): Promise<void>
  /** Deletes a collection you made, and your library's entry for it. */
  deleteCircuit(circuitId: string): Promise<void>
  library(): Promise<LibraryEntry[]>
  saveToLibrary(kind: LibraryDoc['kind'], id: string, tags?: string[]): Promise<LibraryEntry>
  removeFromLibrary(refId: string): Promise<void>
  /** Star (or unstar) something in your library: starred things are listed first. */
  starInLibrary(refId: string, starred: boolean): Promise<void>
  /** Your own tags on something in your library (up to 10), replacing the ones it had. */
  tagInLibrary(refId: string, tags: string[]): Promise<void>
  /** Discover: the newest public drills of other dancers (not the house coach's starter drills). */
  discoverDrills(): Promise<WithId<ItemDoc>[]>
  /** Discover: the newest public collections of other dancers. */
  discoverCollections(): Promise<WithId<CircuitDoc>[]>
  /** The 20 most copied drills (discover/top, counted daily), most copied first. Empty before the first count. */
  topDrills(): Promise<DiscoverTopDoc['drills']>
  /** A Spotify song's name, or null when it can't be found. No sign-in needed. */
  songTitle(url: string): Promise<string | null>
  /** Your personal keys for AI assistants (MCP), newest first: names and hints, never the keys. */
  apiKeys(): Promise<ApiKeyInfo[]>
  /** A new key, shown this once. */
  makeApiKey(name: string): Promise<MakeApiKeyRes>
  revokeApiKey(id: string): Promise<void>
  circuits(owner: OwnerRef): Promise<WithId<CircuitDoc>[]>
  circuit(circuitId: string): Promise<WithId<CircuitDoc> | null>
  saveCircuit(input: CircuitInput, circuitId?: string): Promise<WithId<CircuitDoc>>
  /**
   * Makes (or refreshes) a share link's copy of a drill or collection and
   * returns its id. `id` is d-<itemId> or c-<circuitId>; if someone else
   * already shared that thing under it, a fresh id is used instead.
   */
  share(input: ShareInput, id: string): Promise<string>
  /** A share link's drill or collection. Needs no sign-in. Null when it's gone. */
  shared(shareId: string): Promise<ShareDoc | null>
  /** Takes your own share link down (its drill or collection was made private). Someone else's, or none, is left alone. */
  unshare(shareId: string): Promise<void>

  // ---- training ----
  /** Saves a session; returns the local day it counted toward and that day's credit. */
  logSession(session: SessionDoc): Promise<{ day: string; credit: DayDoc }>
  myStats(): Promise<MyProgress>
  /** Your logged and played sessions, newest first (the most recent 200). */
  mySessions(): Promise<WithId<SessionDoc>[]>
  /** How each drill felt the last time you rated it, by item id. */
  assessments(): Promise<Record<string, AssessmentDoc>>
  /** Rates a drill you did (`at` is when you did it); a new rating replaces the old. */
  assess(itemId: string, rating: Assessment, at: string): Promise<AssessmentDoc>
  /** What you wrote about how a drill went, one note per session, oldest first. Only yours. */
  drillNotes(itemId: string): Promise<DrillNote[]>
  /** Writes the note for the session that started at `at`; empty text takes it away. Returns them all. */
  setDrillNote(itemId: string, at: string, text: string): Promise<DrillNote[]>
  /** Whether friends may see your drill history (off unless you turn it on). */
  historyShared(): Promise<boolean>
  setHistoryShared(shared: boolean): Promise<void>
  /** A friend's drill history, if they share it with you; null otherwise. */
  friendHistory(uid: string): Promise<Record<string, AssessmentDoc> | null>
  leaderboard(scope: BoardScope): Promise<LeaderboardDoc>

  // ---- social ----
  checkin(req: CheckinReq): Promise<CheckinRes>
  /** Who of my friends, and me, checked in for this event's night (local to the event). */
  eventNight(eventId: string): Promise<EventNight>
  nearby(): Promise<NearbyRes>
  setNearby(req: NearbyReq): Promise<NearbyRes>

  // ---- settings ----
  settings(): Promise<SettingsDoc>
  saveSettings(patch: Partial<SettingsDoc>): Promise<SettingsDoc>
  registerPush(token: string): Promise<void>
  report(req: ReportReq): Promise<void>
  /** A bug report, with what the app attaches (features/bugs/context.ts). */
  reportBug(req: BugReq): Promise<void>

  // ---- Smart training ----
  /** Picks drills for what you described (or records what Decide for me gave); kept to tune picking. */
  smartPick(req: SmartPickReq): Promise<SmartPickRes>
  /** You skipped a drill in a Smart training session: it gets given less. */
  smartSkip(req: SmartSkipReq): Promise<void>
  /** How often you skipped each drill in Smart training, by drill id. */
  smartSkips(): Promise<Record<string, number>>

  // ---- WS-LAUNCH ----
  /** Who I blocked. Their content and sprites are hidden from me everywhere (useBlocked). */
  blocked(): Promise<BlockedPerson[]>
  /** Blocks someone: ends any friendship; neither side can friend the other. */
  block(uid: string): Promise<void>
  unblock(uid: string): Promise<void>
  /** The moderators' list. Throws forbidden without the admin claim. */
  adminReports(): Promise<AdminReport[]>
  resolveReport(reportId: string, action: ReportAction): Promise<void>
  /** The moderators' list of bug reports, newest first. */
  adminBugs(): Promise<AdminBug[]>
  /** Closes (deletes) a bug report. */
  closeBug(bugId: string): Promise<void>
  /** Admin portal: every dance (event). */
  adminEvents(): Promise<AdminEvent[]>
  /** Admin portal: a new dance, or a change to one. */
  saveEvent(req: AdminEventReq): Promise<AdminEvent>
  /** Admin portal: dancers whose handle starts with `q` (the newest without one). */
  adminPeople(q: string): Promise<AdminPerson[]>
  setCoach(uid: string, coach: boolean): Promise<void>
  /** The email you sign in with (null for a guest), and how you sign in. */
  account(): Promise<Account>
  /**
   * Starts changing your sign-in email: a link goes to the new address, and the
   * change happens when you tap it. Fails with forbidden when it has been a while since you signed in.
   */
  changeEmail(email: string): Promise<void>
  /** Logs out of this device. Nothing is deleted; logging back in brings it all back. */
  signOut(): Promise<void>
  /** Deletes my account and everything in it, then signs out. */
  deleteAccount(): Promise<void>
  /** The opaque id for my friends board picture (og /img/board/friends-<id>.png). */
  shareBoardKey(): Promise<string>
  // ---- end WS-LAUNCH ----
}

/**
 * The drills your circuits use that aren't in your library yet. A circuit is
 * a collection of your drills, so its drills belong in your library with it:
 * a circuit saved from someone else, or one from before this rule, brings them.
 */
export function missingDrills(entries: readonly LibraryEntry[]): string[] {
  const have = new Set(entries.flatMap((e) => (e.kind === 'item' ? [e.id] : [])))
  const want = entries.flatMap((e) => e.circuit?.steps.map((s) => s.itemId) ?? [])
  return [...new Set(want)].filter((id) => !have.has(id))
}
