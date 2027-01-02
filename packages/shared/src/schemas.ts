// Zod schemas for every Firestore collection and every API request and
// response. These are the contract between the web app, the API and the jobs:
// change them only through the coordinator (TECH_DESIGN.md, section 3).
//
// Documents are strict: an unknown field fails to parse, the same as the
// security rules deny it.
import { z } from 'zod'

// ---------- building blocks ----------

/** ISO 8601 timestamp with a timezone, e.g. 2026-12-14T19:30:00.000Z. */
export const IsoTime = z.iso.datetime({ offset: true })
/** A local calendar day, yyyy-mm-dd. */
export const DayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const Hex = z.string().regex(/^#[0-9a-f]{6}$/i)
export const Id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_:-]+$/)
/** Lowercase letters, digits and underscores, 3 to 20 long. */
export const Handle = z.string().regex(/^[a-z0-9_]{3,20}$/)
export const Geohash6 = z.string().regex(/^[0-9bcdefghjkmnpqrstuvwxyz]{6}$/)
export const Url = z.url({ protocol: /^https?$/ }).max(2048)

export const Role = z.enum(['lead', 'follow', 'both'])
export const Room = z.enum(['den', 'loft', 'garage', 'rooftop'])
/**
 * Every item is a drill now. The other values stay only so items saved before
 * videos, songs and notes were removed still read; the app hides them, and the
 * rules let clients write drills only.
 */
export const ItemType = z.enum(['video', 'song', 'playlist', 'note', 'drill'])
/** Where a drill's link is from (the app works it out from the link). 'file' is a link straight to a video, photo or sound; 'web' any other page. */
export const Provider = z.enum(['youtube', 'spotify', 'apple', 'instagram', 'tiktok', 'vimeo', 'loom', 'facebook', 'drive', 'photos', 'file', 'web'])
/** Any https web link: a host name with a dot, no port or sign-in details. Firestore's rules check the same. */
export const WebLink = z.string().max(2048).regex(/^https:\/\/([A-Za-z0-9-]+\.)+[A-Za-z]{2,}([/?#][^\s]*)?$/)
/**
 * Who sees a drill: 'public' is anyone, 'private' only you. 'friends' is from
 * before there were only the two, and now means private too.
 */
export const Visibility = z.enum(['private', 'friends', 'public'])
export const Via = z.enum(['qr', 'link', 'nearby'])
/**
 * 'smart' is no longer written (smart drills were removed); it stays so the
 * sessions people saved with it still parse and count.
 */
export const SessionKind = z.enum(['smart', 'circuit', 'item', 'log'])
export const CheckinStatus = z.enum(['here', 'home'])
export const Weekday = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])

/** The look of a dancer. Same fields as the canvas Sprite component. */
export const SpriteLook = z.strictObject({
  skin: Hex,
  hair: Hex,
  hairLong: z.boolean(),
  /** No hair at all (hairLong is then false). Missing means hair. */
  bald: z.boolean().optional(),
  /** A crop top: the shirt stops above the waist. Missing means a regular tee. */
  crop: z.boolean().optional(),
  top: Hex,
  bottom: Hex,
  shoes: Hex,
  /** Chains round the neck, top one first: up to five, each gold or silver. */
  chains: z.array(z.enum(['gold', 'silver'])).max(5).optional(),
})

export const OwnerRef = z.strictObject({
  kind: z.enum(['user', 'event']),
  id: Id,
})

// ---------- collections (TECH_DESIGN.md section 3) ----------

/** The dance your dancer does in their studio (S2). */
export const DanceMove = z.enum(['floss', 'twerk', 'ghost-lead', 'ghost-follow', 'carlton'])
/** What the app is mostly for: friends (opens on the map) or training (opens on Train). */
export const Focus = z.enum(['friends', 'train'])
/** Social dancer, or a competitor's WSDC level. */
export const DancerLevel = z.enum(['social', 'newcomer', 'novice', 'intermediate', 'advanced', 'allstar', 'champion'])

/** Links to your social media, shown in your studio. */
export const MAX_SOCIAL_LINKS = 4
export const SocialLink = z.string().max(200).regex(/^https:\/\/[^\s/]+\.[^\s]+$/)

/** users/{uid} */
export const UserDoc = z.strictObject({
  handle: Handle,
  displayName: z.string().trim().min(1).max(40),
  role: Role,
  sprite: SpriteLook,
  catchphrase: z.string().max(40),
  studio: z.strictObject({ room: Room }),
  homeScene: z.string().regex(/^[a-z0-9-]{2,20}$/),
  createdAt: IsoTime,
  /** Set by admins only (rules deny clients setting it). Coaches get their own map pin. */
  coach: z.boolean().optional(),
  move: DanceMove.optional(),
  focus: Focus.optional(),
  level: DancerLevel.optional(),
  links: z.array(SocialLink).min(1).max(MAX_SOCIAL_LINKS).optional(),
})

/** users/{uid}/private/settings */
export const SettingsDoc = z.strictObject({
  email: z.email().optional(),
  pushTokens: z.array(z.string().min(1).max(4096)).max(10),
  reminders: z.strictObject({
    push: z.boolean(),
    days: z.array(Weekday).max(7),
    /** Local time of day, HH:mm. */
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    tz: z.string().min(1).max(64),
  }),
  locationConsent: z.boolean(),
})

/** users/{uid}/private/reminderState (jobs only) */
export const ReminderStateDoc = z.strictObject({
  /** Days until the next reminder; null once reminders have stopped. */
  gapDays: z.number().int().positive().nullable(),
  nextAt: IsoTime.nullable(),
  stopped: z.boolean(),
  lastOpenAt: IsoTime.nullable(),
  lastSentAt: IsoTime.nullable(),
})

/** users/{uid}/public/stats (jobs only) */
export const StatsDoc = z.strictObject({
  days28: z.number().int().min(0).max(28),
  minutes28: z.number().int().min(0),
  updatedAt: IsoTime,
})

/** handles/{handle} (api only) */
export const HandleDoc = z.strictObject({ uid: Id })

/** friendships/{uidA_uidB}, ids sorted (api only) */
export const FriendshipDoc = z.strictObject({
  a: Id,
  b: Id,
  via: Via,
  createdAt: IsoTime,
})

/** events/{eventId} */
export const EventDoc = z.strictObject({
  name: z.string().min(1).max(60),
  /** RFC 5545 recurrence rule, e.g. FREQ=WEEKLY;BYDAY=TH */
  schedule: z.string().regex(/^FREQ=/),
  /** Local start and end times, HH:mm. */
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  tz: z.string().min(1).max(64),
  venue: z.string().min(1).max(80),
  geo: z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), geohash: z.string().min(4).max(12) }),
  scene: z.string().regex(/^[a-z0-9-]{2,20}$/),
  /** The poster code (S14). */
  code: z.string().regex(/^[A-Z0-9]{4,10}$/),
  sprite: SpriteLook.optional(),
})

/** users/{uid}/places/{eventId} */
export const PlaceDoc = z.strictObject({ addedAt: IsoTime, via: Via })

/** items/{itemId} */
/** A Spotify track, album or playlist, as open.spotify.com/<kind>/<id> (web/src/media/spotify.ts). */
export const SongUrl = z.string().regex(/^https:\/\/open\.spotify\.com\/(track|album|playlist)\/[A-Za-z0-9]{22}$/)

export const ItemDoc = z.strictObject({
  owner: OwnerRef,
  type: ItemType,
  url: Url.optional(),
  provider: Provider.optional(),
  title: z.string().trim().min(1).max(100),
  thumb: Url.optional(),
  /** What the drill is for: what to get better at. */
  objective: z.string().max(300).optional(),
  text: z.string().max(2000).optional(),
  durationSec: z.number().int().min(0).max(86400).optional(),
  /** A song to practice it to: a Spotify track, album or playlist. */
  song: SongUrl.optional(),
  tags: z.array(z.string().min(1).max(24)).max(10),
  inStudio: z.boolean(),
  visibility: Visibility,
  /** Shown in Discover (opt-in, public only). Public alone means anyone with the link. */
  discover: z.boolean().optional(),
  /** Public drills: the owner's display name then, so anyone can see who made it (only friends can read profiles). The rules check it. */
  ownerName: z.string().min(1).max(40).optional(),
  createdAt: IsoTime,
})

export const CircuitStep = z.strictObject({
  itemId: Id,
  seconds: z.number().int().min(10).max(3600),
})

/** circuits/{circuitId}. totalSec must equal the sum of the steps. */
export const CircuitDoc = z
  .strictObject({
    owner: OwnerRef,
    name: z.string().trim().min(1).max(60),
    steps: z.array(CircuitStep).min(1).max(30),
    /** A song to practise the whole collection to: a Spotify track, album or playlist. */
    song: SongUrl.optional(),
    /** Kept in step with `visibility` (public means published); events' collections use it alone. */
    published: z.boolean(),
    /** 'public': anyone sees it. Missing (older collections) or 'private': only you. */
    visibility: z.enum(['private', 'public']).optional(),
    totalSec: z.number().int().min(10),
    /** Shown in Discover (opt-in, public only). */
    discover: z.boolean().optional(),
    /** Public collections: the owner's display name then (see ItemDoc.ownerName). */
    ownerName: z.string().min(1).max(40).optional(),
    createdAt: IsoTime,
  })
  .refine((c) => c.totalSec === c.steps.reduce((s, x) => s + x.seconds, 0), {
    message: 'totalSec must equal the sum of step seconds',
    path: ['totalSec'],
  })

/** One drill as a share link shows it: a copy, so the link works for anyone, signed in or not. */
/** Public, the one thing that decides who sees a drill or a collection: anyone, or only its owner. */
export const isPublicItem = (it: { visibility: string }) => it.visibility === 'public'
export const isPublicCircuit = (c: { owner: { kind: string }; published: boolean; visibility?: string }) =>
  c.visibility === 'public' || (c.owner.kind === 'event' && c.published)

export const SharedDrill = z.strictObject({
  title: z.string().trim().min(1).max(100),
  /** The drill's goal. */
  objective: z.string().max(300).optional(),
  text: z.string().max(2000).optional(),
  url: WebLink.optional(),
  provider: Provider.optional(),
  song: SongUrl.optional(),
  /** In a collection: how long this step runs. */
  seconds: z.number().int().min(10).max(3600).optional(),
})

/**
 * shares/{shareId}: a drill or a collection someone shared by link. Anyone
 * can read one (no sign-in); only its owner writes it. The id is
 * d-<itemId> or c-<circuitId> for your own things (sharing again refreshes
 * it), else a random one.
 */
export const ShareDoc = z.strictObject({
  kind: z.enum(['drill', 'collection']),
  owner: Id,
  /** Who shared it, as they look: their dancer and their move. */
  by: z.strictObject({ name: z.string().min(1).max(40), handle: z.string().max(30), sprite: SpriteLook, move: DanceMove.optional() }),
  title: z.string().trim().min(1).max(100),
  drills: z.array(SharedDrill).min(1).max(30),
  updatedAt: IsoTime,
})

/** users/{uid}/library/{refId} */
export const LibraryDoc = z.strictObject({
  kind: z.enum(['item', 'circuit']),
  id: Id,
  tags: z.array(z.string().min(1).max(24)).max(10),
  savedAt: IsoTime,
  /** No longer used (archiving was removed); still accepted so older entries load. */
  archivedAt: IsoTime.optional(),
  /** Starred: listed first in your library and on Practice. */
  starred: z.literal(true).optional(),
})

/** users/{uid}/sessions/{id} */
export const SessionDoc = z.strictObject({
  startedAt: IsoTime,
  seconds: z.number().int().min(0).max(6 * 3600),
  kind: SessionKind,
  items: z.array(Id).max(100),
  /** The device's timezone, so the day credit lands on the local day. */
  tz: z.string().min(1).max(64),
  /** Logged practice: what you worked on, in your words. */
  note: z.string().max(140).optional(),
  /** The collections played, so the log can name them and list their drills under them. */
  circuits: z.array(Id).max(20).optional(),
  /** Quick practice: the key tags you chose to work on that time (quick.ts). */
  tags: z.array(z.string().min(1).max(24)).max(10).optional(),
})

/** How a drill felt, said after doing it. */
export const Assessment = z.enum(['easy', 'right', 'hard'])

/**
 * locations/{uid}: where you are for the Local board, opt in, only ever a
 * 4-character geohash (a cell about 20 by 40 km), never coordinates; label is
 * what Settings shows ("Near Bop Night", "Your area"). Yours alone to read.
 */
export const LocationDoc = z.strictObject({
  geohash4: z.string().regex(/^[0-9b-hjkmnp-z]{4}$/),
  label: z.string().min(1).max(60),
  setAt: IsoTime,
})

/** One rating in a drill's history. */
export const RatedEntry = z.strictObject({ rating: Assessment, at: IsoTime })

/**
 * users/{uid}/assessments/{itemId}: your latest rating of a drill and when you
 * did it (the session's start), its spaced-practice schedule (srs.ts: ease,
 * interval in days, ratings so far, when it's next due) and your last 50
 * ratings. The schedule fields are absent on ratings saved before they
 * existed. Owner only, and friends when you share your history.
 */
export const AssessmentDoc = z.strictObject({
  rating: Assessment,
  at: IsoTime,
  ease: z.number().min(1.3).max(3.5).optional(),
  interval: z.number().min(0).max(3650).optional(),
  reps: z.number().int().min(0).max(100_000).optional(),
  due: IsoTime.optional(),
  history: z.array(RatedEntry).max(50).optional(),
})

/** One note on how a drill went: written on Session done, at that session's start. */
export const DrillNote = z.strictObject({ at: IsoTime, text: z.string().min(1).max(280) })

/**
 * users/{uid}/drillNotes/{itemId}: what you wrote about a drill, one note per
 * session, oldest first, the last 100. Owner only: never shared, even when
 * your ratings are.
 */
export const DrillNotesDoc = z.strictObject({ notes: z.array(DrillNote).max(100) })

/** users/{uid}/public/history: whether friends may see your drill history (off unless you turn it on). */
export const HistoryShareDoc = z.strictObject({ shared: z.boolean() })

/** users/{uid}/days/{yyyy-mm-dd} (jobs only) */
export const DayDoc = z.strictObject({
  /** Credited seconds, capped at 20 minutes. minutes28 is summed from these (scoring.stats28). */
  seconds: z.number().int().min(0).max(1200),
  /** Everything practised that day, uncapped. Kept so later sessions add up the cap correctly; it does not feed minutes28. */
  rawSeconds: z.number().int().min(0),
})

/** checkins/{eventId}_{date}/people/{uid} (api only) */
export const CheckinDoc = z.strictObject({
  status: CheckinStatus,
  expiresAt: IsoTime,
})

/** nearby/{uid} (api only). Never exact coordinates. */
export const NearbyDoc = z.strictObject({
  geohash6: Geohash6,
  eventId: Id.optional(),
  expiresAt: IsoTime,
})

/** pokes/{id} (api only). Pokes are gone: nothing writes these now, and account deletion still removes old ones. */
export const PokeDoc = z.strictObject({
  from: Id,
  to: Id,
  eventId: Id.optional(),
  createdAt: IsoTime,
})

export const BoardRow = z.strictObject({
  uid: Id,
  handle: Handle,
  displayName: z.string().min(1).max(40),
  sprite: SpriteLook,
  /** Their move, so share pictures can draw them doing it. */
  move: DanceMove.optional(),
  days28: z.number().int().min(0).max(28),
  minutes28: z.number().int().min(0),
})

/**
 * leaderboards/{scope} (jobs only): "global", "scene:<id>", or "local-<uid>",
 * the people within 100 miles of that person (only they can read it).
 * "friends" is computed by the client.
 */
export const LeaderboardDoc = z.strictObject({
  scope: z.string().regex(/^(global|scene:[a-z0-9-]{2,20}|friends|local|local-[A-Za-z0-9_:-]{1,128})$/),
  rows: z.array(BoardRow).max(100),
  updatedAt: IsoTime,
})

/** reports/{id} (api only) */
export const ReportDoc = z.strictObject({
  from: Id,
  targetKind: z.enum(['user', 'item', 'circuit', 'event']),
  targetId: Id,
  reason: z.string().min(1).max(500),
  createdAt: IsoTime,
})

/** What the app adds to a bug report, so it can be found again. Shown to the person before it's sent. */
export const BugContext = z.strictObject({
  /** The app build (VITE_BUILD_ID). */
  version: z.string().min(1).max(60),
  /** The last screens, oldest first: paths only, no query or hash. */
  screens: z.array(z.string().max(120)).max(10),
  /** Errors the app hit this visit, newest last. */
  errors: z.array(z.string().max(300)).max(5),
  /** The browser and phone. */
  device: z.string().max(300),
  /** Screen size, as "390x844". */
  viewport: z.string().regex(/^\d{1,5}x\d{1,5}$/),
})

/** POST /bugs */
/** POST /shares: make or refresh a share link. `id` is d-<itemId> or c-<circuitId>. */
export const ShareReq = z
  .strictObject({
    id: z.string().regex(/^[dc]-[A-Za-z0-9_-]{1,98}$/),
    kind: z.enum(['drill', 'collection']),
    title: z.string().trim().min(1).max(100),
    drills: z.array(SharedDrill).min(1).max(30),
  })
  .refine((r) => r.kind === 'collection' || r.drills.length === 1, { message: 'a drill link carries one drill', path: ['drills'] })
export const ShareRes = z.strictObject({ id: z.string() })

export const BugReq = z.strictObject({
  text: z.string().trim().min(1).max(2000),
  context: BugContext,
})

/** bugReports/{id} (api only; moderators read it) */
export const BugDoc = z.strictObject({
  from: Id,
  text: z.string().min(1).max(2000),
  context: BugContext,
  createdAt: IsoTime,
})

/** users/{uid}/blocks/{otherUid} (api only) */
export const BlockDoc = z.strictObject({ createdAt: IsoTime })

/** Every collection, by a short name, for tests and tooling. */
export const COLLECTIONS = {
  users: { path: 'users/{uid}', schema: UserDoc },
  settings: { path: 'users/{uid}/private/settings', schema: SettingsDoc },
  reminderState: { path: 'users/{uid}/private/reminderState', schema: ReminderStateDoc },
  stats: { path: 'users/{uid}/public/stats', schema: StatsDoc },
  historyShare: { path: 'users/{uid}/public/history', schema: HistoryShareDoc },
  locations: { path: 'locations/{uid}', schema: LocationDoc },
  handles: { path: 'handles/{handle}', schema: HandleDoc },
  friendships: { path: 'friendships/{pairId}', schema: FriendshipDoc },
  events: { path: 'events/{eventId}', schema: EventDoc },
  places: { path: 'users/{uid}/places/{eventId}', schema: PlaceDoc },
  items: { path: 'items/{itemId}', schema: ItemDoc },
  circuits: { path: 'circuits/{circuitId}', schema: CircuitDoc },
  library: { path: 'users/{uid}/library/{refId}', schema: LibraryDoc },
  sessions: { path: 'users/{uid}/sessions/{id}', schema: SessionDoc },
  assessments: { path: 'users/{uid}/assessments/{itemId}', schema: AssessmentDoc },
  drillNotes: { path: 'users/{uid}/drillNotes/{itemId}', schema: DrillNotesDoc },
  days: { path: 'users/{uid}/days/{day}', schema: DayDoc },
  checkins: { path: 'checkins/{eventDay}/people/{uid}', schema: CheckinDoc },
  nearby: { path: 'nearby/{uid}', schema: NearbyDoc },
  pokes: { path: 'pokes/{id}', schema: PokeDoc },
  leaderboards: { path: 'leaderboards/{scope}', schema: LeaderboardDoc },
  reports: { path: 'reports/{id}', schema: ReportDoc },
  shares: { path: 'shares/{shareId}', schema: ShareDoc },
  bugReports: { path: 'bugReports/{id}', schema: BugDoc },
  blocks: { path: 'users/{uid}/blocks/{otherUid}', schema: BlockDoc },
} as const

// ---------- API (TECH_DESIGN.md section 4) ----------

/** Every error response from api and og has this shape. */
export const ApiError = z.strictObject({
  error: z.strictObject({
    code: z.enum([
      'bad_request',
      'unauthenticated',
      'forbidden',
      'not_found',
      'conflict',
      'rate_limited',
      'not_implemented',
      'internal',
    ]),
    message: z.string(),
    details: z.unknown().optional(),
  }),
})

export const PublicProfile = z.strictObject({
  uid: Id,
  handle: Handle,
  displayName: z.string(),
  role: Role,
  sprite: SpriteLook,
  catchphrase: z.string(),
  studio: z.strictObject({ room: Room }),
  homeScene: z.string(),
  move: DanceMove.optional(),
  links: z.array(z.string()).optional(),
  /** How many drills are in their studio (the only kind of item there is). */
  counts: z.strictObject({ drill: z.number().int() }),
})

export const ClaimHandleReq = z.strictObject({ handle: Handle })
export const ClaimHandleRes = z.strictObject({ handle: Handle })

export const AddFriendReq = z
  .strictObject({ handle: Handle.optional(), code: z.string().min(4).max(64).optional(), via: Via })
  .refine((r) => (r.handle ? 1 : 0) + (r.code ? 1 : 0) === 1, { message: 'give exactly one of handle or code' })
export const AddFriendRes = z.strictObject({ friendshipId: Id, friend: PublicProfile, created: z.boolean() })

export const AddPlaceReq = z.strictObject({ eventCode: z.string().regex(/^[A-Z0-9]{4,10}$/) })
export const AddPlaceRes = z.strictObject({ eventId: Id, event: EventDoc, created: z.boolean() })

/** POST /me/local: where the phone is, once. Used to find the nearest dance; never stored. */
export const LocalReq = z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
/**
 * The nearest dance (within LOCAL_RADIUS_M), now in your places and your home scene; null when none is near.
 * Then `nearest` names the closest dance we know at any distance (null when there are none at all).
 */
export const LocalRes = z.strictObject({
  found: AddPlaceRes.nullable(),
  scene: z.string().nullable(),
  nearest: z.strictObject({ name: z.string(), km: z.number().int().nonnegative() }).nullable(),
})
/** How far a dance can be and still count as your local one. */
export const LOCAL_RADIUS_M = 100_000

export const CheckinReq = z.strictObject({
  eventId: Id,
  status: CheckinStatus,
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
})
export const CheckinRes = z.strictObject({ status: CheckinStatus, expiresAt: IsoTime })

export const NearbyReq = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  on: z.boolean(),
})
export const NearbyPerson = z.strictObject({
  uid: Id,
  handle: Handle,
  displayName: z.string(),
  sprite: SpriteLook,
  catchphrase: z.string(),
  isFriend: z.boolean(),
  /** Same cell, a neighbouring cell, or checked in at the same event. */
  where: z.enum(['here', 'close', 'event']),
})
export const NearbyRes = z.strictObject({ on: z.boolean(), expiresAt: IsoTime.nullable(), people: z.array(NearbyPerson) })

export const PushRegisterReq = z.strictObject({ token: z.string().min(1).max(4096) })
export const OkRes = z.strictObject({ ok: z.literal(true) })

export const ReportReq = z.strictObject({
  targetKind: z.enum(['user', 'item', 'circuit', 'event']),
  id: Id,
  reason: z.string().min(1).max(500),
  block: z.boolean().optional(),
})

/** GET /world: the roads between people in your world. Rules hide other people's friendships, so the API builds this. */
export const WorldEdgesRes = z.strictObject({
  edges: z.array(z.strictObject({ from: Id, to: Id })),
})

/** POST /me/first-friend: no fields; Tom is the same first friend for everyone. */
export const FirstFriendReq = z.strictObject({})
/** POST /me/starter: optionally the dancer's level, which picks the starter circuit. */
/**
 * POST /me/starter. `collections`: the starter collections picked at sign-up
 * (STARTER_CATALOG ids). Without it, an older app's request: the level's
 * collection for a competitor, else all of them.
 */
export const StarterReq = z.strictObject({
  level: DancerLevel.optional(),
  /** Older apps: starter collections. */
  collections: z.array(z.string().min(1).max(60)).max(20).optional(),
  /** The starter drills picked at sign-up (STARTER_DRILLS ids). */
  drills: z.array(z.string().min(1).max(60)).max(20).optional(),
})
/**
 * POST /me/starter: the starter drills and circuits added to a new player's
 * library, once. `added` is false when they
 * were already added before (the call is idempotent).
 */
export const StarterRes = z.strictObject({
  added: z.boolean(),
  items: z.number().int().min(0),
  circuits: z.number().int().min(0),
})

export const HealthRes = z.strictObject({ ok: z.literal(true), service: z.string(), version: z.string() })

/** The API's routes. The api service registers exactly these, and openapi.json lists them. */
/** GET /song?url=: a Spotify song's name (null when Spotify doesn't say). */
export const SongRes = z.object({ title: z.string().max(200).nullable() })
export type SongRes = z.infer<typeof SongRes>

// ---------- personal keys for AI assistants (MCP) ----------

/** A key's name, as you call it in Settings ("Claude"). */
export const ApiKeyName = z.string().trim().min(1).max(40)

/**
 * apiKeys/{sha-256 of the key, hex} (api only): a personal key an AI assistant
 * uses to act as you through /mcp. The key itself is shown once and never stored.
 */
export const ApiKeyDoc = z.strictObject({
  uid: Id,
  name: ApiKeyName,
  /** The key's last 4 characters, so you can tell keys apart. */
  hint: z.string().max(8),
  createdAt: IsoTime,
  /** When it was last used (to the hour). */
  usedAt: IsoTime.optional(),
})

/** A key as Settings lists it: its id is the stored hash, never the key. */
export const ApiKeyInfo = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  name: ApiKeyName,
  hint: z.string().max(8),
  createdAt: IsoTime,
  usedAt: IsoTime.optional(),
})
export const ApiKeysRes = z.strictObject({ keys: z.array(ApiKeyInfo) })
export const MakeApiKeyReq = z.strictObject({ name: ApiKeyName })
/** The key, shown this once. */
export const MakeApiKeyRes = z.strictObject({ key: z.string(), info: ApiKeyInfo })

export const API_ROUTES = [
  { method: 'GET', path: '/healthz', auth: false, res: HealthRes },
  { method: 'GET', path: '/u/:handle', auth: false, res: PublicProfile },
  { method: 'POST', path: '/handles/claim', auth: true, req: ClaimHandleReq, res: ClaimHandleRes },
  { method: 'POST', path: '/friends', auth: true, req: AddFriendReq, res: AddFriendRes },
  { method: 'POST', path: '/places', auth: true, req: AddPlaceReq, res: AddPlaceRes },
  { method: 'POST', path: '/checkins', auth: true, req: CheckinReq, res: CheckinRes },
  { method: 'POST', path: '/nearby', auth: true, req: NearbyReq, res: NearbyRes },
  { method: 'GET', path: '/nearby', auth: true, res: NearbyRes },
  { method: 'POST', path: '/push/register', auth: true, req: PushRegisterReq, res: OkRes },
  { method: 'POST', path: '/reports', auth: true, req: ReportReq, res: OkRes },
  { method: 'POST', path: '/bugs', auth: true, req: BugReq, res: OkRes },
  { method: 'POST', path: '/shares', auth: true, req: ShareReq, res: ShareRes },
  { method: 'DELETE', path: '/shares/:id', auth: true, res: OkRes },
  { method: 'GET', path: '/song', auth: false, res: SongRes },
  { method: 'GET', path: '/world', auth: true, res: WorldEdgesRes },
  { method: 'POST', path: '/me/starter', auth: true, req: StarterReq, res: StarterRes },
  { method: 'POST', path: '/me/local', auth: true, req: LocalReq, res: LocalRes },
  { method: 'POST', path: '/me/first-friend', auth: true, req: FirstFriendReq, res: AddFriendRes },
  { method: 'GET', path: '/me/keys', auth: true, res: ApiKeysRes },
  { method: 'POST', path: '/me/keys', auth: true, req: MakeApiKeyReq, res: MakeApiKeyRes },
  { method: 'DELETE', path: '/me/keys/:id', auth: true, res: OkRes },
] as const

// ---------- types, inferred from the schemas (same names) ----------

export type SpriteLook = z.infer<typeof SpriteLook>
export type Role = z.infer<typeof Role>
export type Room = z.infer<typeof Room>
export type ItemType = z.infer<typeof ItemType>
export type Provider = z.infer<typeof Provider>
export type Visibility = z.infer<typeof Visibility>
export type Via = z.infer<typeof Via>
export type SessionKind = z.infer<typeof SessionKind>
export type ApiKeyDoc = z.infer<typeof ApiKeyDoc>
export type ApiKeyInfo = z.infer<typeof ApiKeyInfo>
export type ApiKeysRes = z.infer<typeof ApiKeysRes>
export type MakeApiKeyRes = z.infer<typeof MakeApiKeyRes>
export type CheckinStatus = z.infer<typeof CheckinStatus>
export type Weekday = z.infer<typeof Weekday>
export type OwnerRef = z.infer<typeof OwnerRef>
export type DanceMove = z.infer<typeof DanceMove>
export type Focus = z.infer<typeof Focus>
export type DancerLevel = z.infer<typeof DancerLevel>
export type UserDoc = z.infer<typeof UserDoc>
export type SettingsDoc = z.infer<typeof SettingsDoc>
export type ReminderStateDoc = z.infer<typeof ReminderStateDoc>
export type StatsDoc = z.infer<typeof StatsDoc>
export type HandleDoc = z.infer<typeof HandleDoc>
export type FriendshipDoc = z.infer<typeof FriendshipDoc>
export type EventDoc = z.infer<typeof EventDoc>
export type PlaceDoc = z.infer<typeof PlaceDoc>
export type ItemDoc = z.infer<typeof ItemDoc>
export type CircuitStep = z.infer<typeof CircuitStep>
export type CircuitDoc = z.infer<typeof CircuitDoc>
export type LibraryDoc = z.infer<typeof LibraryDoc>
export type SessionDoc = z.infer<typeof SessionDoc>
export type Assessment = z.infer<typeof Assessment>
export type AssessmentDoc = z.infer<typeof AssessmentDoc>
export type RatedEntry = z.infer<typeof RatedEntry>
export type DrillNote = z.infer<typeof DrillNote>
export type DrillNotesDoc = z.infer<typeof DrillNotesDoc>
export type LocationDoc = z.infer<typeof LocationDoc>
export type HistoryShareDoc = z.infer<typeof HistoryShareDoc>
export type DayDoc = z.infer<typeof DayDoc>
export type CheckinDoc = z.infer<typeof CheckinDoc>
export type NearbyDoc = z.infer<typeof NearbyDoc>
export type PokeDoc = z.infer<typeof PokeDoc>
export type BoardRow = z.infer<typeof BoardRow>
export type LeaderboardDoc = z.infer<typeof LeaderboardDoc>
export type ReportDoc = z.infer<typeof ReportDoc>
export type SharedDrill = z.infer<typeof SharedDrill>
export type ShareDoc = z.infer<typeof ShareDoc>
export type BugContext = z.infer<typeof BugContext>
export type BugReq = z.infer<typeof BugReq>
export type ShareReq = z.infer<typeof ShareReq>
export type ShareRes = z.infer<typeof ShareRes>
export type BugDoc = z.infer<typeof BugDoc>
export type BlockDoc = z.infer<typeof BlockDoc>
export type ApiError = z.infer<typeof ApiError>
export type PublicProfile = z.infer<typeof PublicProfile>
export type AddFriendReq = z.infer<typeof AddFriendReq>
export type AddFriendRes = z.infer<typeof AddFriendRes>
export type AddPlaceRes = z.infer<typeof AddPlaceRes>
export type CheckinReq = z.infer<typeof CheckinReq>
export type CheckinRes = z.infer<typeof CheckinRes>
export type NearbyReq = z.infer<typeof NearbyReq>
export type NearbyPerson = z.infer<typeof NearbyPerson>
export type NearbyRes = z.infer<typeof NearbyRes>
export type ReportReq = z.infer<typeof ReportReq>
export type WorldEdgesRes = z.infer<typeof WorldEdgesRes>
export type StarterReq = z.infer<typeof StarterReq>
export type StarterRes = z.infer<typeof StarterRes>
export type LocalReq = z.infer<typeof LocalReq>
export type LocalRes = z.infer<typeof LocalRes>
