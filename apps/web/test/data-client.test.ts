// Gate 0: every DataClient method on the fake client, checked against the
// shared schemas.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import * as S from '@8bit/shared'
import { DataError, type DataClient } from '../src/data/client.ts'
import { SEED } from '@8bit/shared'
import { withExtras } from '../src/data/client.ts'
import { createFakeClient } from '../src/data/fake.ts'

const withId = <T extends z.ZodType>(s: T) => z.intersection(s, z.object({ id: z.string() }))
const ok = <T extends z.ZodType>(schema: T, v: unknown) => {
  const r = schema.safeParse(v)
  expect(r.success, r.error?.message).toBe(true)
}
const SpriteOpt = S.SpriteLook.optional()
const WorldNode = z.strictObject({
  id: z.string(), kind: z.enum(['me', 'friend', 'coach', 'event', 'metro']), name: z.string(), sprite: SpriteOpt,
  ref: S.OwnerRef.nullable(), scene: z.string(), isNew: z.boolean(),
})
const World = z.strictObject({ nodes: z.array(WorldNode), edges: z.array(z.strictObject({ from: z.string(), to: z.string() })) })
const Feed = z.array(z.strictObject({
  id: z.string(), kind: z.enum(['item', 'circuit', 'friend', 'event']), at: S.IsoTime,
  who: z.strictObject({ name: z.string(), sprite: SpriteOpt, ref: S.OwnerRef }), text: z.string(), href: z.string().startsWith('/'),
}))

// Every method of the interface must be exercised below; this list is checked against the object.
const CALLED = new Set<string>()
function track(c: DataClient): DataClient {
  return new Proxy(c, {
    get(t, k: string) {
      const v = (t as unknown as Record<string, unknown>)[k]
      if (typeof v === 'function') CALLED.add(k)
      return v
    },
  })
}

describe('fake DataClient against the schemas', async () => {
  const raw = createFakeClient()
  const c = track(raw)
  const me = { kind: 'user', id: 'u_me' } as const

  it('people', async () => {
    ok(withId(S.UserDoc).nullable(), await c.me())
    ok(S.PublicProfile, await c.profile('maya'))
    expect(await c.profile('nobody_here')).toBeNull()
    ok(withId(S.UserDoc), await c.user('u_rio'))
    const fr = await c.friends()
    expect(fr.length).toBeGreaterThan(0)
    for (const f of fr) ok(withId(S.UserDoc), f)
    ok(S.ClaimHandleRes, await c.claimHandle('dani'))
    await expect(c.claimHandle('maya')).rejects.toMatchObject({ code: 'conflict' })
    ok(withId(S.UserDoc), await c.saveMe({ catchphrase: 'Stretch on 5' }))
  })

  it('friends are two-sided and idempotent', async () => {
    const first = await c.addFriend({ handle: 'sam', via: 'qr' })
    ok(S.AddFriendRes, first)
    expect(first.created).toBe(true)
    const again = await c.addFriend({ handle: 'sam', via: 'qr' })
    expect(again.created).toBe(false)
    expect(Object.keys(raw.db.friendships).filter((k) => k === S.friendshipId('u_me', 'u_sam'))).toHaveLength(1)
    await expect(c.addFriend({ handle: 'dani', via: 'qr' })).rejects.toBeInstanceOf(DataError)
    await expect(c.addFriend({ handle: 'nobody_here', via: 'qr' })).rejects.toMatchObject({ code: 'not_found' })
  })

  it('world, feed, events, places', async () => {
    const w = await c.world()
    const x = await c.worldExtras()
    expect(withExtras(w, x).edges).toEqual(w.edges)
    ok(World, w)
    expect(w.nodes.some((n) => n.kind === 'me')).toBe(true)
    expect(w.nodes.some((n) => n.kind === 'coach')).toBe(true)
    expect(w.nodes.some((n) => n.kind === 'event')).toBe(true)
    const feed = await c.sinceLastTime()
    ok(Feed, feed)
    expect(feed.length).toBeGreaterThan(0)
    ok(withId(S.EventDoc), await c.event('ev_bop'))
    const p = await c.addPlace('SUNSOC')
    ok(S.AddPlaceRes, p)
    expect((await c.world()).nodes.some((n) => n.id === 'ev_sunday')).toBe(true)
    await expect(c.addPlace('NOPE00')).rejects.toMatchObject({ code: 'not_found' })
  })

  it('content', async () => {
    for (const it of await c.items({ kind: 'user', id: 'u_maya' })) ok(withId(S.ItemDoc), it)
    ok(withId(S.ItemDoc), await c.item('it_maya_stretch'))
    const mine = await c.saveItem({ type: 'drill', title: 'Test drill', text: 'hi', durationSec: 60, tags: ['t'], inStudio: true, visibility: 'friends' })
    ok(withId(S.ItemDoc), mine)
    await c.deleteItem(mine.id)
    expect(await c.item(mine.id)).toBeNull()
    for (const l of await c.library()) ok(withId(S.LibraryDoc), { ...l, item: undefined, circuit: undefined })
    const saved = await c.saveToLibrary('item', 'it_rio_lead', ['slow'])
    expect(saved.item?.id).toBe('it_rio_lead')
    await c.removeFromLibrary('it_rio_lead')
    expect((await c.library()).some((l) => l.id === 'it_rio_lead')).toBe(false)
    for (const ci of await c.circuits({ kind: 'user', id: 'u_rio' })) ok(withId(S.CircuitDoc), ci)
    ok(withId(S.CircuitDoc), await c.circuit('ci_rio_warmup'))
    // Discover: others' public drills and collections (not mine, not the house coach's), and the top drills.
    const found = await c.discoverDrills()
    expect(found.length).toBeGreaterThan(0)
    for (const it of found) {
      ok(withId(S.ItemDoc), it)
      expect(it.visibility).toBe('public')
      expect(it.owner.id).not.toBe('u_wren')
      expect(it.owner.id).not.toBe(SEED.me)
    }
    for (const ci of await c.discoverCollections()) {
      ok(withId(S.CircuitDoc), ci)
      expect(ci.visibility).toBe('public')
    }
    ok(S.DiscoverTopDoc, { at: SEED.now, drills: await c.topDrills() })
    ok(S.SongRes, { title: await c.songTitle('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC') })
    // Star something in the library, and unstar it.
    await c.saveToLibrary('item', 'it_rio_anchor')
    await c.starInLibrary('it_rio_anchor', true)
    expect((await c.library()).find((e) => e.id === 'it_rio_anchor')?.starred).toBe(true)
    await c.starInLibrary('it_rio_anchor', false)
    expect((await c.library()).find((e) => e.id === 'it_rio_anchor')?.starred).toBeUndefined()
    // Your own tags on it, replaced.
    await c.tagInLibrary('it_rio_anchor', ['footwork', 'warmup'])
    expect((await c.library()).find((e) => e.id === 'it_rio_anchor')?.tags).toEqual(['footwork', 'warmup'])
    // Keys for AI assistants: made (shown once), listed without the key, revoked.
    const made = await c.makeApiKey('Claude')
    ok(S.MakeApiKeyRes, made)
    const listed = { keys: await c.apiKeys() }
    ok(S.ApiKeysRes, listed)
    expect(listed.keys.map((k) => k.id)).toEqual([made.info.id])
    expect(JSON.stringify(listed)).not.toContain(made.key)
    await c.revokeApiKey(made.info.id)
    expect(await c.apiKeys()).toEqual([])
    const ci = await c.saveCircuit({
      name: 'Mine', published: false,
      steps: [{ itemId: 'it_rio_anchor', seconds: 60 }, { itemId: 'it_wren_walk', seconds: 90 }],
    })
    ok(withId(S.CircuitDoc), ci)
    expect(ci.totalSec).toBe(150)
  })

  it('training', async () => {
    ok(S.StarterRes, await c.addStarter())
    expect((await c.dances()).map((d) => d.id).sort()).toEqual(Object.keys(SEED.events).sort())
    expect(await c.myLocation()).toMatchObject({ geohash4: 'dqcj' })
    expect((await c.leaderboard('local')).rows.map((r) => r.uid)).not.toContain('u_omar')
    await c.setLocation({ geohash4: 'dr5r', label: 'Your area' })
    expect((await c.leaderboard('local')).rows.map((r) => r.uid)).toContain('u_omar')
    await c.clearLocation()
    expect(await c.myLocation()).toBeNull()
    expect((await c.leaderboard('local')).rows).toEqual([])
    const far = await c.findLocalDance({ lat: 0, lng: 0 })
    ok(S.LocalRes, far)
    expect(far).toMatchObject({ found: null, scene: null })
    expect(far.nearest!.km).toBeGreaterThan(100)
    const near = await c.findLocalDance({ lat: SEED.events.ev_bop.geo.lat + 0.01, lng: SEED.events.ev_bop.geo.lng })
    ok(S.LocalRes, near)
    expect(near.scene).toBe(near.found!.event.scene)
    expect((await c.me())!.homeScene).toBe(near.scene)
    const tom = await c.addFirstFriend()
    ok(S.AddFriendRes, tom)
    expect(tom).toMatchObject({ created: true, friend: { handle: 'tom', displayName: 'Tom', catchphrase: 'Thanks for the add!' } })
    expect((await c.addFirstFriend()).created).toBe(false)
    expect(await c.item('it_tom_myspace')).toMatchObject({ type: 'drill', inStudio: true })
    const logged = await c.logSession({ startedAt: '2026-12-14T18:00:00.000Z', seconds: 60, kind: 'smart', items: [], tz: 'America/New_York' })
    expect(logged.day).toBe('2026-12-14')
    ok(S.DayDoc, logged.credit)
    const sessions = await c.mySessions()
    expect(sessions.find((s) => s.startedAt === '2026-12-14T18:00:00.000Z' && s.seconds === 60)).toMatchObject({ startedAt: '2026-12-14T18:00:00.000Z', seconds: 60, kind: 'smart' })
    for (const s of sessions) ok(S.SessionDoc, (({ id: _id, ...rest }) => rest)(s))
    expect(sessions.map((s) => s.startedAt)).toEqual([...sessions.map((s) => s.startedAt)].sort().reverse())
    const before = await c.assessments()
    expect(before.it_rio_anchor).toEqual({ rating: 'hard', at: '2026-12-13T19:00:00.000Z' })
    for (const a of Object.values(before)) ok(S.AssessmentDoc, a)
    ok(S.AssessmentDoc, await c.assess('it_rio_anchor', 'easy', '2026-12-14T18:00:00.000Z'))
    ok(S.DrillNotesDoc, { notes: await c.setDrillNote('it_rio_anchor', '2026-12-14T18:00:00.000Z', 'Rushed the 6') })
    ok(S.DrillNotesDoc, { notes: await c.drillNotes('it_rio_anchor') })
    expect((await c.assessments()).it_rio_anchor).toMatchObject({ rating: 'easy', at: '2026-12-14T18:00:00.000Z', reps: 2 })
    expect(await c.historyShared()).toBe(false)
    await c.setHistoryShared(true)
    expect(await c.historyShared()).toBe(true)
    // Maya shares hers; Theo (not a friend) can't be read.
    const maya = await c.friendHistory('u_maya')
    for (const a of Object.values(maya ?? {})) ok(S.AssessmentDoc, a)
    expect(maya?.it_maya_stretch?.history).toHaveLength(2)
    expect(await c.friendHistory('u_nobody')).toBeNull()
    const prog = await c.myStats()
    ok(S.StatsDoc, prog.stats)
    for (const d of Object.values(prog.days)) ok(S.DayDoc, d)
    for (const scope of ['friends', 'global', 'scene:dc'] as const) ok(S.LeaderboardDoc, await c.leaderboard(scope))
    const friendsBoard = await c.leaderboard('friends')
    const friendIds = new Set([me.id, ...(await c.friends()).map((f) => f.id)])
    for (const r of friendsBoard.rows) expect(friendIds.has(r.uid)).toBe(true)
  })

  it('social', async () => {
    ok(S.CheckinRes, await c.checkin({ eventId: 'ev_bop', status: 'home' }))
    // The seed's clock is a Monday afternoon: Bop Night (Thursdays) is not on, so "here" is refused.
    await expect(c.checkin({ eventId: 'ev_bop', status: 'here', lat: 38.9847, lng: -77.0947 })).rejects.toMatchObject({ code: 'bad_request' })
    expect((await (c as typeof raw).eventNight('ev_bop')).mine).toBe('home')
    ok(S.NearbyRes, await c.nearby())
    const on = await c.setNearby({ lat: 38.9847, lng: -77.0947, on: true })
    ok(S.NearbyRes, on)
    expect(on.people.some((p) => p.handle === 'priya')).toBe(true)
    expect(Object.keys(raw.db.nearby.u_me)).toEqual(['geohash6', 'expiresAt'])
    const off = await c.setNearby({ lat: 0, lng: 0, on: false })
    expect(off.on).toBe(false)
  })

  it('settings', async () => {
    ok(S.SettingsDoc, await c.settings())
    ok(S.SettingsDoc, await c.saveSettings({ locationConsent: true }))
    await c.registerPush('tok')
    expect((await c.settings()).pushTokens).toContain('tok')
    await c.report({ targetKind: 'user', id: 'u_omar', reason: 'test', block: true })
    expect(Object.keys(raw.db.reports)).toHaveLength(1)
  })

  // WS-LAUNCH
  it('blocks, moderation, share ids and deleting the account', async () => {
    await expect(c.block('u_me')).rejects.toBeInstanceOf(DataError)
    await c.block('u_maya')
    expect((await c.friends()).some((f) => f.id === 'u_maya')).toBe(false)
    const list = await c.blocked()
    expect(list.map((b) => b.uid).sort()).toEqual(['u_maya', 'u_omar'])
    expect(list.find((b) => b.uid === 'u_maya')).toMatchObject({ handle: 'maya', displayName: 'Maya' })
    await c.unblock('u_maya')
    expect((await c.blocked()).map((b) => b.uid)).toEqual(['u_omar'])
    expect(await c.shareBoardKey()).toBe('sbdemo00000000000000000000000000me')

    await expect(c.adminReports()).rejects.toMatchObject({ code: 'forbidden' })
    const mod = track(createFakeClient({ admin: true }))
    await mod.report({ targetKind: 'item', id: 'it_maya_bop', reason: 'spam' })
    const [r] = await mod.adminReports()
    expect(r).toMatchObject({ targetKind: 'item', targetId: 'it_maya_bop', canHide: true, reason: 'spam' })
    await mod.resolveReport(r.id, 'hide')
    expect(await mod.item('it_maya_bop')).toBeNull()
    expect(await mod.adminReports()).toEqual([])

    // Smart practice: filters by words (no model here), OK recorded, skips counted.
    expect(await c.smartPick({ mode: 'ask', source: 'library', ask: 'anchor', tags: ['anchor', 'whip'] })).toMatchObject({ filters: { tags: ['anchor'], feel: [] }, how: 'words' })
    await expect(c.smartPick({ mode: 'ask', source: 'library', ask: ' ', tags: [] })).rejects.toMatchObject({ code: 'bad_request' })
    const decided = await c.smartPick({ mode: 'start', source: 'library', filters: { tags: [], feel: [] }, shown: 1, given: [{ id: 'it_rio_anchor', title: 'Anchor triple', from: 'library' }] })
    await c.smartSkip({ id: 'it_rio_anchor', pickId: decided.pickId })
    expect(await c.smartSkips()).toEqual({ it_rio_anchor: 1 })

    // Bug reports: anyone signed in sends one; moderators read and close them.
    const context = { version: 'b1', screens: ['/train'], errors: [], device: 'test', viewport: '390x844' }
    await expect(c.reportBug({ text: '  ', context })).rejects.toMatchObject({ code: 'bad_request' })
    await c.reportBug({ text: 'Hard turns grey', context })
    await expect(c.adminBugs()).rejects.toMatchObject({ code: 'forbidden' })
    await mod.reportBug({ text: 'Mine too', context })
    const [bug] = await mod.adminBugs()
    expect(bug).toMatchObject({ text: 'Mine too', context, from: 'u_me', handle: 'dani' })
    await expect(c.closeBug(bug.id)).rejects.toMatchObject({ code: 'forbidden' })
    await mod.closeBug(bug.id)
    expect(await mod.adminBugs()).toEqual([])

    // Deleting a collection you made; not someone else's.
    await expect(c.deleteCircuit('ci_maya_anchors')).rejects.toMatchObject({ code: 'forbidden' })
    const doomed = await c.saveCircuit({ name: 'Gone soon', steps: [{ itemId: 'it_me_frame', seconds: 60 }], published: false })
    await c.deleteCircuit(doomed.id)
    expect(await c.circuit(doomed.id)).toBeNull()

    // Share links: make one, read it back (no sign-in needed for the page).
    const link = await c.share({ kind: 'drill', title: 'Frame', drills: [{ title: 'Frame' }] }, 'd-it_me_frame')
    expect((await c.shared(link))?.title).toBe('Frame')
    expect(await c.shared('gone')).toBeNull()
    // Made private: your own link comes down; someone else's stays.
    await c.unshare(link)
    expect(await c.shared(link)).toBeNull()
    await c.unshare('sh_maya_warmup')
    expect(await c.shared('sh_maya_warmup')).toBeTruthy()

    // The admin portal: dances and coaches.
    await expect(c.adminEvents()).rejects.toMatchObject({ code: 'forbidden' })
    const events = await mod.adminEvents()
    for (const e of events) ok(S.AdminEvent, e)
    const bop = events.find((e) => e.id === 'ev_bop')!
    const base = { name: 'Blues Night', schedule: 'FREQ=WEEKLY;BYDAY=MO', startTime: '20:00', endTime: '23:00', tz: 'America/New_York', venue: 'Hall', lat: 38.9, lng: -77, scene: 'dc', code: 'BLUESMON' }
    const made = await mod.saveEvent(base)
    expect(made).toMatchObject({ name: 'Blues Night', geo: { lat: 38.9, lng: -77 } })
    expect(made.geo.geohash).toHaveLength(6)
    await expect(mod.saveEvent({ ...base, code: bop.code })).rejects.toMatchObject({ code: 'conflict' })
    expect((await mod.saveEvent({ ...base, id: made.id, name: 'Blues Monday' })).name).toBe('Blues Monday')
    expect((await mod.adminEvents()).map((e) => e.name)).toContain('Blues Monday')
    const [maya] = await mod.adminPeople('may')
    ok(S.AdminPerson, maya)
    expect(maya).toMatchObject({ handle: 'maya', coach: false })
    await mod.setCoach(maya.uid, true)
    expect((await mod.adminPeople('maya'))[0].coach).toBe(true)
    await mod.setCoach(maya.uid, false)
    expect((await mod.adminPeople('maya'))[0].coach).toBe(false)

    const acct = track(createFakeClient())
    expect(await acct.account()).toEqual({ email: 'you@example.com', via: 'email' })
    await expect(acct.changeEmail('nope')).rejects.toThrow()
    await acct.changeEmail('new@example.com')
    expect((await acct.account()).email).toBe('new@example.com')

    const out = track(createFakeClient())
    await out.signOut()
    expect(await out.me()).toBeNull()

    const gone = track(createFakeClient())
    await gone.deleteAccount()
    expect(await gone.me()).toBeNull()
    expect(await gone.profile('dani')).toBeNull()
  })

  it('every DataClient method was exercised', () => {
    const all = Object.keys(raw).filter((k) => typeof (raw as unknown as Record<string, unknown>)[k] === 'function')
    expect(all.filter((m) => !CALLED.has(m))).toEqual([])
    expect(all.length).toBeGreaterThanOrEqual(33)
  })

  it('a brand-new visitor has no profile until they claim a handle and save', async () => {
    const n = createFakeClient({ newUser: true })
    expect(await n.me()).toBeNull()
    await expect(n.saveMe({ displayName: 'New' })).rejects.toBeInstanceOf(DataError)
    await n.claimHandle('newbie')
    ok(withId(S.UserDoc), await n.saveMe({ handle: 'newbie', displayName: 'New' }))
  })
})
