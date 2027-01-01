// The seed world: stand-in names for the DC scene (TECH_DESIGN.md decision 5).
// The fake DataClient, the emulator seed script and the contract tests all use
// it. Swapping in real names later is a change here, not in code.
//
// Each collection maps a document key to a document. For subcollections the
// key is "<parentId>/<docId>", e.g. library["u_me/it_rio_anchor"].
import * as scoring from './scoring.ts'
import * as srs from './srs.ts'
import * as geo from './geo.ts'
import { TUTORIAL_CIRCUIT, starterCircuits, starterItems, tutorialCircuit } from './starter.ts'
import type {
  AssessmentDoc, BlockDoc, DrillNotesDoc, CheckinDoc, CircuitDoc, DayDoc, EventDoc, FriendshipDoc, HandleDoc, ItemDoc,
  LeaderboardDoc, LibraryDoc, NearbyDoc, PlaceDoc, PokeDoc, ReminderStateDoc, BugDoc, ReportDoc, ShareDoc, SessionDoc,
  SettingsDoc, SpriteLook, StatsDoc, UserDoc,
  HistoryShareDoc,
  LocationDoc,
} from './types.ts'

/** "Now" for the seed world. Tests and the fake client use it as their clock start. */
export const SEED_NOW = '2026-12-14T18:00:00.000Z'
const TODAY = '2026-12-14'
const TZ = 'America/New_York'
const T0 = '2026-11-01T12:00:00.000Z'

const look = (skin: string, hair: string, top: string, bottom: string, hairLong = false, shoes = '#f5f0e6'): SpriteLook => ({
  skin, hair, hairLong, top, bottom, shoes,
})

const person = (
  handle: string, displayName: string, role: UserDoc['role'], sprite: SpriteLook, catchphrase: string,
  room: UserDoc['studio']['room'] = 'den', homeScene = 'dc',
): UserDoc => ({ handle, displayName, role, sprite, catchphrase, studio: { room }, homeScene, createdAt: T0 })

const coach = (u: UserDoc): UserDoc => ({ ...u, coach: true })

const users: Record<string, UserDoc> = {
  u_me: person('dani', 'Dani', 'both', look('#e0a878', '#4a2a17', '#ffc94a', '#26324f'), 'Anchor like you mean it', 'den'),
  u_maya: person('maya', 'Maya', 'follow', look('#8d5524', '#1b1b1f', '#3fd6c4', '#26324f', true), 'Stretch it out!', 'loft'),
  u_rio: coach(person('coach_rio', 'Coach Rio', 'lead', look('#c68642', '#2a1a10', '#ff7a66', '#1d1d22'), 'Lead the body, not the arm', 'rooftop')),
  u_wren: coach(person('coach_wren', 'Coach Wren', 'follow', look('#f1c27d', '#a0522d', '#8a7bff', '#26324f', true), 'Your anchor is your voice', 'loft')),
  u_jun: person('jun', 'Jun', 'lead', look('#f1c27d', '#111111', '#ff7a66', '#3b3b45'), 'Sugar push forever'),
  u_priya: person('priya', 'Priya', 'follow', look('#a5694f', '#1b1b1f', '#ffc94a', '#1d1d22', true), 'Musicality first', 'garage'),
  u_theo: person('theo', 'Theo', 'both', look('#e0a878', '#d4a14a', '#3fd6c4', '#26324f'), 'One more song?', 'garage'),
  u_lena: person('lena', 'Lena', 'follow', look('#ffdbac', '#6b3e26', '#ff7a66', '#26324f', true), 'Hips before feet'),
  u_sam: person('sam', 'Sam', 'lead', look('#8d5524', '#2a1a10', '#8a7bff', '#1d1d22'), 'Here for the triples'),
  u_omar: person('omar', 'Omar', 'lead', look('#c68642', '#111111', '#ffc94a', '#3b3b45'), 'Ask me to dance!', 'rooftop', 'nyc'),
}

const handles: Record<string, HandleDoc> = Object.fromEntries(Object.entries(users).map(([uid, u]) => [u.handle, { uid }]))

const friendPairs: [string, string, FriendshipDoc['via']][] = [
  ['u_me', 'u_maya', 'qr'], ['u_me', 'u_rio', 'link'], ['u_me', 'u_wren', 'link'], ['u_me', 'u_jun', 'qr'],
  ['u_me', 'u_priya', 'nearby'], ['u_me', 'u_theo', 'qr'], ['u_me', 'u_lena', 'qr'],
  ['u_maya', 'u_rio', 'qr'], ['u_maya', 'u_wren', 'qr'], ['u_jun', 'u_sam', 'qr'],
]
const friendships: Record<string, FriendshipDoc> = Object.fromEntries(
  friendPairs.map(([x, y, via]) => {
    const [a, b] = x < y ? [x, y] : [y, x]
    return [`${a}_${b}`, { a, b, via, createdAt: T0 }]
  }),
)

const events: Record<string, EventDoc> = {
  ev_bop: {
    name: 'Bop Night', schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:30', tz: TZ,
    venue: 'Community hall, Bethesda', geo: { lat: 38.9847, lng: -77.0947, geohash: 'dqcjv8' }, scene: 'dc', code: 'BOPNIGHT',
    sprite: look('#c68642', '#1b1b1f', '#ffc94a', '#1d1d22'),
  },
  ev_sunday: {
    name: 'Sunday Social', schedule: 'FREQ=WEEKLY;BYDAY=SU', startTime: '18:00', endTime: '21:00', tz: TZ,
    venue: 'Studio B, Arlington', geo: { lat: 38.8816, lng: -77.091, geohash: 'dqcjjy' }, scene: 'dc', code: 'SUNSOC',
  },
}

const places: Record<string, PlaceDoc> = {
  'u_me/ev_bop': { addedAt: '2026-11-06T01:00:00.000Z', via: 'qr' },
  'u_maya/ev_bop': { addedAt: T0, via: 'qr' },
}

const item = (
  ownerId: string, type: ItemDoc['type'], title: string, extra: Partial<ItemDoc> = {}, kind: 'user' | 'event' = 'user',
): ItemDoc => ({
  owner: { kind, id: ownerId }, type, title, tags: [], inStudio: false, visibility: 'private', createdAt: T0, ...extra,
})

const items: Record<string, ItemDoc> = {
  it_maya_stretch: item('u_maya', 'drill', 'Stretch and anchor', {
    url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', text: 'Stretch into the anchor, then settle into it. Breathe on 5. Keep your frame steady and let the stretch come from your feet, not your arms.', durationSec: 120, tags: ['anchor', 'stretch', 'frame'], inStudio: true, visibility: 'public', discover: true,
    createdAt: '2026-12-13T22:00:00.000Z',
  }),
  it_maya_bop: item('u_maya', 'drill', 'Small anchors from Bop Night', { url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', text: 'Keep the anchor small. Breathe on 5. Land the 6 full, settle into your partner, and be ready for the next 1 before it comes.', durationSec: 60, tags: ['anchor', 'timing'], inStudio: true, visibility: 'public', discover: true }),
  it_rio_anchor: item('u_rio', 'drill', 'Anchor triple, 8 counts', {
    url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', text: 'Triple in place on 5&6, keep your weight back. Small steps under your body, rolling through each foot, knees soft and head still.', durationSec: 60, tags: ['anchor', 'footwork', 'style'], inStudio: true, visibility: 'public', discover: true,
  }),
  it_rio_sugar: item('u_rio', 'drill', 'Sugar push stretch', {
    text: 'Feel the stretch build on 3 and 4.', durationSec: 90, tags: ['connection'], inStudio: true, visibility: 'public', discover: true,
  }),
  it_rio_lead: item('u_rio', 'drill', 'Leading from the body', {
    url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube', text: 'Walk your partner down the slot with your torso, not your arms. Start each move from your feet and core, and let your arms just pass it on.', durationSec: 120, tags: ['lead', 'locomotion'], inStudio: true, visibility: 'public', discover: true,
  }),
  it_wren_walk: item('u_wren', 'drill', 'Walk-walk on the line', {
    text: 'Walk forward on 1 and 2 along the slot.', durationSec: 60, tags: ['footwork'], inStudio: true, visibility: 'public', discover: true,
  }),
  // Bop Night's organizers share a warm-up on the event page.
  it_bop_warmup: item('ev_bop', 'drill', 'Bop Night warm-up', {
    text: 'Before the lesson at 8: two minutes of walks and triples on the slot.', durationSec: 120, tags: ['warmup'], inStudio: true, visibility: 'public',
  }, 'event'),
  it_me_frame: item('u_me', 'drill', 'Keep my frame', { text: 'Anchors, keeping my frame.', durationSec: 60, tags: ['goals'] }),
  // Every new player's starter drills (starter.ts), as the emulator seed and the api have them.
  ...starterItems(),
}

const circuits: Record<string, CircuitDoc> = {
  ci_rio_warmup: {
    owner: { kind: 'user', id: 'u_rio' }, name: 'Ten-minute warm-up',
    steps: [{ itemId: 'it_wren_walk', seconds: 120 }, { itemId: 'it_rio_anchor', seconds: 180 }, { itemId: 'it_rio_sugar', seconds: 300 }],
    published: true, visibility: 'public', discover: true, totalSec: 600, createdAt: T0,
  },
  ci_maya_anchors: {
    owner: { kind: 'user', id: 'u_maya' }, name: 'Anchor practice',
    steps: [{ itemId: 'it_maya_stretch', seconds: 120 }, { itemId: 'it_maya_bop', seconds: 60 }],
    published: true, visibility: 'public', discover: true, totalSec: 180, createdAt: '2026-12-13T22:30:00.000Z',
  },
  ...starterCircuits(),
  [TUTORIAL_CIRCUIT]: tutorialCircuit(),
}

const library: Record<string, LibraryDoc> = {
  'u_me/it_rio_anchor': { kind: 'item', id: 'it_rio_anchor', tags: ['anchor'], savedAt: '2026-11-10T12:00:00.000Z' },
  'u_me/it_rio_sugar': { kind: 'item', id: 'it_rio_sugar', tags: [], savedAt: '2026-11-10T12:00:00.000Z' },
  'u_me/it_wren_walk': { kind: 'item', id: 'it_wren_walk', tags: ['footwork'], savedAt: '2026-11-12T12:00:00.000Z' },
  'u_me/ci_rio_warmup': { kind: 'circuit', id: 'ci_rio_warmup', tags: [], savedAt: '2026-11-12T12:00:00.000Z' },
}

// Practice histories over the last 28 days: [days ago, seconds].
const histories: Record<string, [number, number][]> = {
  u_me: [[0, 420], [1, 900], [3, 600], [4, 1500], [6, 300], [8, 1200], [10, 600], [13, 480], [15, 900], [20, 300]],
  u_maya: [[0, 1200], [1, 1200], [2, 600], [3, 900], [5, 1200], [7, 600], [9, 900], [11, 1200], [14, 600], [16, 900], [18, 600], [21, 1200]],
  u_rio: [[0, 1800], [2, 1200], [4, 1200], [6, 1200], [8, 1200], [10, 1200], [12, 1200], [14, 1200]],
  u_wren: [[1, 1200], [3, 1200], [5, 1200], [7, 1200], [9, 1200], [11, 1200], [13, 1200], [15, 1200]],
  u_jun: [[0, 300], [2, 600], [9, 600]],
  u_priya: [[1, 900], [2, 900], [4, 900], [6, 900], [8, 900], [10, 900]],
  u_theo: [[0, 600], [5, 600]],
  u_lena: [[3, 1200], [4, 1200], [12, 600], [19, 600]],
  u_sam: [[0, 900], [1, 900], [2, 900], [3, 900], [4, 900], [5, 900], [6, 900]],
  u_omar: [[2, 600], [3, 600], [7, 600]],
}

const days: Record<string, DayDoc> = {}
const sessions: Record<string, SessionDoc> = {}
const stats: Record<string, StatsDoc> = {}
for (const [uid, hist] of Object.entries(histories)) {
  const mine: Record<string, DayDoc> = {}
  hist.forEach(([ago, sec], i) => {
    const day = scoring.addDays(TODAY, -ago)
    mine[day] = scoring.creditDay(undefined, sec)
    days[`${uid}/${day}`] = mine[day]
    // 'smart' on purpose: sessions saved before smart drills were removed must still load and count.
    sessions[`${uid}/s${i}`] = { startedAt: `${day}T23:00:00.000Z`, seconds: sec, kind: i % 2 ? 'smart' : 'log', items: [], tz: TZ }
  })
  stats[uid] = { ...scoring.stats28(mine, TODAY), updatedAt: SEED_NOW }
}

const row = (uid: string) => {
  const u = users[uid]
  return { uid, handle: u.handle, displayName: u.displayName, sprite: u.sprite, ...(u.move ? { move: u.move } : {}), days28: stats[uid].days28, minutes28: stats[uid].minutes28 }
}
// Where people are for the Local board (a 4-character geohash, opt in): DC
// and Baltimore are within 100 miles of each other; Philadelphia and New York
// aren't. Theo hasn't set one.
const locations: Record<string, LocationDoc> = {
  u_me: { geohash4: 'dqcj', label: 'Near Bop Night', setAt: T0 },
  u_maya: { geohash4: 'dqcj', label: 'Your area', setAt: T0 },
  u_rio: { geohash4: 'dqcj', label: 'Your area', setAt: T0 },
  u_wren: { geohash4: 'dqcj', label: 'Your area', setAt: T0 },
  u_priya: { geohash4: 'dqcj', label: 'Your area', setAt: T0 },
  u_sam: { geohash4: 'dqcj', label: 'Your area', setAt: T0 },
  u_jun: { geohash4: 'dqcx', label: 'Your area', setAt: T0 },
  u_lena: { geohash4: 'dr4e', label: 'Your area', setAt: T0 },
  u_omar: { geohash4: 'dr5r', label: 'Your area', setAt: T0 },
}
const local = geo.localBoards(new Map(Object.entries(locations).map(([u, l]) => [u, l.geohash4])), Object.keys(users).map(row), scoring.sortBoard)

const leaderboards: Record<string, LeaderboardDoc> = {
  global: { scope: 'global', rows: scoring.sortBoard(Object.keys(users).map(row)), updatedAt: SEED_NOW },
  ...Object.fromEntries([...local].map(([u, rows]) => [`local-${u}`, { scope: `local-${u}`, rows, updatedAt: SEED_NOW }])),
  'scene:dc': {
    scope: 'scene:dc',
    rows: scoring.sortBoard(Object.keys(users).filter((u) => users[u].homeScene === 'dc').map(row)),
    updatedAt: SEED_NOW,
  },
}

const settings: Record<string, SettingsDoc> = {
  u_me: {
    pushTokens: [], locationConsent: false,
    reminders: { push: true, days: ['mon', 'wed', 'thu', 'sat'], time: '18:30', tz: TZ },
  },
}

const reminderState: Record<string, ReminderStateDoc> = {
  u_me: { gapDays: 1, nextAt: '2026-12-15T18:00:00.000Z', stopped: false, lastOpenAt: SEED_NOW, lastSentAt: null },
}

const checkins: Record<string, CheckinDoc> = {
  'ev_bop_2026-12-10/u_maya': { status: 'here', expiresAt: '2026-12-11T05:00:00.000Z' },
}

const nearby: Record<string, NearbyDoc> = {
  u_priya: { geohash6: 'dqcjv8', expiresAt: '2026-12-14T21:00:00.000Z' },
  u_sam: { geohash6: 'dqcjv9', expiresAt: '2026-12-14T20:00:00.000Z' },
}

// Pokes are gone; the collection stays empty (old ones are only deleted with an account).
const pokes: Record<string, PokeDoc> = {}

// How my saved drills felt the last time I did them (saved before the
// schedule and history existed, as older ratings are), and Maya's, with her
// history, which she shares with friends.
const assessments: Record<string, AssessmentDoc> = {
  'u_me/it_rio_anchor': { rating: 'hard', at: '2026-12-13T19:00:00.000Z' },
  'u_me/it_wren_walk': { rating: 'easy', at: '2026-12-06T19:00:00.000Z' },
  'u_maya/it_maya_stretch': srs.withRating(srs.withRating(null, { rating: 'hard', at: '2026-12-08T19:00:00.000Z' }), { rating: 'right', at: '2026-12-12T19:00:00.000Z' }),
}
// What I wrote after the anchor drill last time.
const drillNotes: Record<string, DrillNotesDoc> = {
  'u_me/it_rio_anchor': { notes: [{ at: '2026-12-13T19:00:00.000Z', text: 'Weight back on 5 felt better. Still rushing the 6.' }] },
}
const historyShare: Record<string, HistoryShareDoc> = { u_maya: { shared: true } }
const reports: Record<string, ReportDoc> = {}
const bugReports: Record<string, BugDoc> = {}
// Maya shared her warm-up by link: anyone can open it, signed in or not.
const shares: Record<string, ShareDoc> = {
  sh_maya_warmup: {
    kind: 'collection', owner: 'u_maya',
    by: { name: users.u_maya.displayName, handle: users.u_maya.handle, sprite: users.u_maya.sprite },
    title: 'Maya’s warm-up',
    drills: [
      { title: 'Stretch and anchor', text: 'Stretch on 1, anchor on 5 and 6.', seconds: 120 },
      { title: 'Small anchors from Bop Night', text: 'Keep the anchor small. Breathe on 5.', seconds: 60 },
    ],
    updatedAt: T0,
  },
}
const blocks: Record<string, BlockDoc> = {}

export const SEED = {
  now: SEED_NOW,
  me: 'u_me',
  users, settings, reminderState, stats, handles, friendships, events, places, items, circuits, library,
  sessions, assessments, drillNotes, historyShare, locations, days, checkins, nearby, pokes, leaderboards, reports, bugReports, shares, blocks,
}
