// WS-RANKS against the Firestore emulator (Gate 2, "Training: day credit" and
// "Ranks"): the session trigger writes days and stats, and one run of the
// hourly job writes the boards. Runs under npm run test:emulator.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DayDoc, LeaderboardDoc, StatsDoc, type SessionDoc } from '@8bit/shared'
import { zonedInstant } from '../src/reminders/align.ts'
import { dayFromSessions } from '../src/ranks/credit.ts'
import { ranksOnSession, ranksRun } from '../src/ranks/functions.ts'
import { creditSession, recompute, runLeaderboards } from '../src/ranks/job.ts'
import { hasEmulator, harness, rand, seedPeople, userDoc, type Harness } from './emu.ts'

const NY = 'America/New_York'
const session = (startedAt: string, seconds: number, tz = NY): SessionDoc => ({ startedAt, seconds, kind: 'log', items: [], tz })

describe.skipIf(!hasEmulator)('ranks jobs (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  const getDay = async (uid: string, day: string) => {
    const s = await h.db.doc(`users/${uid}/days/${day}`).get()
    return s.exists ? DayDoc.parse(s.data()) : null
  }
  const getStats = async (uid: string) => StatsDoc.parse((await h.db.doc(`users/${uid}/public/stats`).get()).data())
  const getBoard = async (scope: string) => LeaderboardDoc.parse((await h.db.doc(`leaderboards/${scope}`).get()).data())
  /** Writes a session and runs the trigger on it, as Cloud Functions would. */
  const log = async (uid: string, s: SessionDoc, now: Date, id = `s_${rand(6)}`) => {
    await h.db.doc(`users/${uid}/sessions/${id}`).set(s)
    await creditSession(h.db, uid, null, s, now)
    return id
  }

  it('a 1-minute session counts that day', async () => {
    const uid = `u_one_${rand(6)}`
    const at = zonedInstant(2031, 5, 6, 8, 0, NY)
    await log(uid, session(at.toISOString(), 60), at)
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 60, rawSeconds: 60 })
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 1 })
  })

  it('any practice counts: 59 seconds is a training day and a minute', async () => {
    const uid = `u_short_${rand(6)}`
    const at = zonedInstant(2031, 5, 6, 8, 0, NY)
    await log(uid, session(at.toISOString(), 59), at)
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 59, rawSeconds: 59 })
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 1 })
  })

  it('a day caps at 20 minutes of credit', async () => {
    const uid = `u_cap_${rand(6)}`
    const at = zonedInstant(2031, 5, 6, 9, 0, NY)
    for (const [i, sec] of [900, 900, 1500].entries()) {
      await log(uid, session(new Date(at.getTime() + i * 3600_000).toISOString(), sec), at)
    }
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 1200, rawSeconds: 3300 })
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 20 })
  })

  it.each(['America/New_York', 'Asia/Tokyo', 'Pacific/Auckland'])('a session at 23:59 local counts on that local day (%s)', async (tz) => {
    const uid = `u_late_${rand(6)}`
    const at = zonedInstant(2031, 5, 6, 23, 59, tz)
    // Logged a minute later, already the next local day.
    await log(uid, session(at.toISOString(), 300, tz), new Date(at.getTime() + 120_000))
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 300, rawSeconds: 300 })
    expect(await getDay(uid, '2031-05-07')).toBeNull()
    expect(await getDay(uid, '2031-05-05')).toBeNull()
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 5 })
  })

  it('runs through the deployed trigger, and a retry changes nothing', async () => {
    const uid = `u_retry_${rand(6)}`
    const s = session(zonedInstant(2031, 5, 6, 12, 0, NY).toISOString(), 420)
    await h.db.doc(`users/${uid}/sessions/a`).set(s)
    const event = {
      params: { uid, id: 'a' },
      data: { before: { exists: false, data: () => undefined }, after: { exists: true, data: () => s } },
    }
    const run = (ranksOnSession as unknown as { run(e: unknown): Promise<void> }).run
    await run(event)
    const first = await getDay(uid, '2031-05-06')
    await run(event) // an at-least-once redelivery
    await creditSession(h.db, uid, null, s, new Date())
    expect(first).toEqual({ seconds: 420, rawSeconds: 420 })
    expect(await getDay(uid, '2031-05-06')).toEqual(first)
  })

  it('handles a session moved to another day, and a deleted session', async () => {
    const uid = `u_edit_${rand(6)}`
    const now = zonedInstant(2031, 5, 8, 12, 0, NY)
    const a = session(zonedInstant(2031, 5, 6, 12, 0, NY).toISOString(), 600)
    const b = session(zonedInstant(2031, 5, 6, 18, 0, NY).toISOString(), 300)
    await log(uid, a, now, 'a')
    await log(uid, b, now, 'b')
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 900, rawSeconds: 900 })

    const moved = { ...b, startedAt: zonedInstant(2031, 5, 7, 18, 0, NY).toISOString() }
    await h.db.doc(`users/${uid}/sessions/b`).set(moved)
    await creditSession(h.db, uid, b, moved, now)
    expect(await getDay(uid, '2031-05-06')).toEqual({ seconds: 600, rawSeconds: 600 })
    expect(await getDay(uid, '2031-05-07')).toEqual({ seconds: 300, rawSeconds: 300 })
    expect(await getStats(uid)).toMatchObject({ days28: 2, minutes28: 15 })

    await h.db.doc(`users/${uid}/sessions/a`).delete()
    await creditSession(h.db, uid, a, null, now)
    expect(await getDay(uid, '2031-05-06')).toBeNull()
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 5 })
  })

  it('the scoring job on fixture data: exact days28, minutes28 and board order, ties by name', async () => {
    const id = rand(6)
    const now = new Date('2032-01-15T12:00:00.000Z')
    const fixture: Record<string, { name: string; scene: string; days: Record<string, number> }> = {
      ana: { name: `Ana ${id}`, scene: 'dc', days: { '2032-01-15': 3000, '2032-01-14': 60, '2032-01-13': 59 } },
      dee: { name: `Dee ${id}`, scene: 'dc', days: { '2032-01-15': 600, '2032-01-02': 600 } },
      ben: { name: `Ben ${id}`, scene: 'dc', days: { '2032-01-10': 600, '2032-01-01': 600 } },
      cal: { name: `Cal ${id}`, scene: 'dc', days: { '2031-12-19': 1200, '2031-12-18': 1200 } },
      zed: { name: `Zed ${id}`, scene: `nyc-${id}`, days: { '2032-01-15': 1200 } },
      eve: { name: `Eve ${id}`, scene: 'dc', days: { '2031-11-01': 1200 } },
    }
    const uid = (k: string) => `u_fx_${k}_${id}`
    await seedPeople(h.db, Object.entries(fixture).map(([k, f]) => ({ uid: uid(k), name: f.name })))
    for (const [k, f] of Object.entries(fixture)) {
      await h.db.doc(`users/${uid(k)}`).update({ homeScene: f.scene })
      for (const [d, sec] of Object.entries(f.days)) await h.db.doc(`users/${uid(k)}/days/${d}`).set(dayFromSessions([{ seconds: sec }])!)
      await recompute(h.db, uid(k), [], 'UTC', now, null)
    }
    const stats = Object.fromEntries(await Promise.all(Object.keys(fixture).map(async (k) => {
      const s = await getStats(uid(k))
      return [k, [s.days28, s.minutes28]] as const
    })))
    expect(stats).toEqual({ ana: [3, 22], dee: [2, 20], ben: [2, 20], cal: [1, 20], zed: [1, 20], eve: [0, 0] })

    // Local: Ana in DC, Dee in Baltimore, Zed in New York; the others set no location.
    const at = (k: string, geohash4: string) => h.db.doc(`locations/${uid(k)}`).set({ geohash4, label: 'Your area', setAt: now.toISOString() })
    await Promise.all([at('ana', 'dqcj'), at('dee', 'dqcx'), at('zed', 'dr5r')])

    await runLeaderboards(h.db, now)
    const mine = (b: LeaderboardDoc) => b.rows.filter((r) => r.uid.endsWith(`_${id}`)).map((r) => r.uid)
    expect(mine(await getBoard('global'))).toEqual(['ana', 'ben', 'dee', 'cal', 'zed'].map(uid))
    expect(mine(await getBoard('scene:dc'))).toEqual(['ana', 'ben', 'dee', 'cal'].map(uid))
    expect(mine(await getBoard(`scene:nyc-${id}`))).toEqual([uid('zed')])
    expect(mine(await getBoard(`local-${uid('ana')}`))).toEqual(['ana', 'dee'].map(uid))
    expect(mine(await getBoard(`local-${uid('zed')}`))).toEqual([uid('zed')])
    expect((await h.db.doc(`leaderboards/local-${uid('ben')}`).get()).exists).toBe(false)

    // Taking your location away takes your Local board away, and you off Ana's.
    await h.db.doc(`locations/${uid('dee')}`).delete()
    await runLeaderboards(h.db, now)
    expect((await h.db.doc(`leaderboards/local-${uid('dee')}`).get()).exists).toBe(false)
    expect(mine(await getBoard(`local-${uid('ana')}`))).toEqual([uid('ana')])
  })

  it('boards update within one scheduled run of a session being logged; scene boards hold only that scene', async () => {
    const id = rand(6)
    // ranksRun runs on the real clock, so this test does too.
    const now = new Date()
    const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString()
    const dc = `u_dc_${id}`
    const nyc = `u_nyc_${id}`
    const quiet = `u_quiet_${id}`
    await seedPeople(h.db, [{ uid: dc, name: `Dana ${id}` }, { uid: nyc, name: `Nico ${id}` }, { uid: quiet, name: `Quinn ${id}` }])
    await h.db.doc(`users/${nyc}`).update({ homeScene: 'nyc' })

    await runLeaderboards(h.db, now)
    expect((await getBoard('global')).rows.some((r) => r.uid.endsWith(id))).toBe(false)

    // Dana's session goes through the trigger; Nico's trigger never ran.
    await log(dc, session(minsAgo(60), 900), now)
    await h.db.doc(`users/${nyc}/sessions/s1`).set(session(minsAgo(90), 1500, 'America/New_York'))

    // One scheduled run.
    const r = await new Promise<{ ok: boolean; healed: number }>((resolve, reject) => {
      const res = { json: resolve, status: () => res, send: reject, end: reject, set: () => res, setHeader: () => res, on: () => res }
      const req = { method: 'POST', headers: {}, body: {}, header: () => undefined, get: () => undefined }
      Promise.resolve((ranksRun as unknown as (q: unknown, s: unknown) => unknown)(req, res)).catch(reject)
    })
    expect(r.ok).toBe(true)
    expect(r.healed).toBeGreaterThanOrEqual(1)

    const global = await getBoard('global')
    const row = (b: LeaderboardDoc, uid: string) => b.rows.find((x) => x.uid === uid)
    expect(row(global, dc)).toMatchObject({ days28: 1, minutes28: 15, displayName: `Dana ${id}` })
    expect(row(global, nyc)).toMatchObject({ days28: 1, minutes28: 20 })
    expect(row(global, quiet)).toBeUndefined()
    const dcBoard = await getBoard('scene:dc')
    expect(row(dcBoard, dc)).toBeDefined()
    expect(row(dcBoard, nyc)).toBeUndefined()
    // Every row on the DC board is a homeScene: dc person.
    const homes = await Promise.all(dcBoard.rows.map(async (x) => (await h.db.doc(`users/${x.uid}`).get()).get('homeScene')))
    expect(new Set(homes)).toEqual(new Set(['dc']))
    expect(row(await getBoard('scene:nyc'), nyc)).toBeDefined()
    // Global order holds for everyone on it: days practiced, then name (minutes never count).
    const rows = global.rows
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]]
      expect(a.days28 > b.days28 || (a.days28 === b.days28 && a.displayName.localeCompare(b.displayName, 'en') <= 0)).toBe(true)
    }
  })

  it('drops days that left the 4-week window at the next run', async () => {
    const uid = `u_old_${rand(6)}`
    await seedPeople(h.db, [{ uid, name: 'Olive' }])
    await h.db.doc(`users/${uid}`).set({ ...userDoc('Olive'), homeScene: 'dc' })
    const then = new Date('2034-03-01T15:00:00.000Z')
    await log(uid, session('2034-03-01T14:00:00.000Z', 600), then)
    expect(await getStats(uid)).toMatchObject({ days28: 1, minutes28: 10 })
    const later = new Date('2034-04-01T15:00:00.000Z')
    await runLeaderboards(h.db, later)
    expect(await getStats(uid)).toMatchObject({ days28: 0, minutes28: 0 })
    expect((await getBoard('global')).rows.some((r) => r.uid === uid)).toBe(false)
    // The day itself stays: nothing is taken away from the calendar.
    expect(await getDay(uid, '2034-03-01')).toEqual({ seconds: 600, rawSeconds: 600 })
  })
})
