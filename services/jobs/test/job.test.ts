// The reminder job with a fake clock and an in-memory store (Gate 2, "Reminders").
import { describe, expect, it } from 'vitest'
import { localDayKey, localHhmm, localWeekday, zonedInstant } from '../src/reminders/align.ts'
import { processOne, runReminders, settingsChange } from '../src/reminders/job.ts'
import { BOP, START, TZ, dailyNews, dayDiff, mayaPosts, settings, sim } from './world.ts'

const DAY = 86_400_000
const days = (n: number) => new Date(START.getTime() + n * DAY)

describe('backoff schedule', () => {
  it('60 days with no app open: reminders on days 1, 3, 7, 15 and 31, then never again', async () => {
    const s = sim()
    await s.open(START)
    await s.runUntil(days(60), dailyNews(s.w))
    expect(s.sends.map((x) => dayDiff(START, x.at))).toEqual([1, 3, 7, 15, 31])
    for (const x of s.sends) expect(localHhmm(x.at, TZ)).toBe('18:30')
    expect(s.w.reminderState.u_me).toMatchObject({ stopped: true, nextAt: null, gapDays: null })
  })

  it('an app open resets the schedule', async () => {
    const s = sim()
    await s.open(START)
    await s.runUntil(days(9), dailyNews(s.w)) // reminders on days 1, 3 and 7
    const reopen = s.now
    await s.open(reopen)
    expect(s.w.reminderState.u_me.gapDays).toBe(1)
    await s.runUntil(days(60), dailyNews(s.w))
    const after = s.sends.filter((x) => x.at > reopen).map((x) => dayDiff(reopen, x.at))
    expect(s.sends.filter((x) => x.at <= reopen).map((x) => dayDiff(START, x.at))).toEqual([1, 3, 7])
    expect(after).toEqual([1, 3, 7, 15, 31])
  })

  it('opening the app after reminders stopped starts them again', async () => {
    const s = sim()
    await s.open(START)
    await s.runUntil(days(40), dailyNews(s.w))
    expect(s.sends).toHaveLength(5)
    await s.open(s.now)
    await s.runUntil(days(43), dailyNews(s.w))
    expect(s.sends).toHaveLength(6)
  })
})

describe('preferences', () => {
  it('only on the chosen days, at the chosen time', async () => {
    const s = sim(START, settings({ days: ['mon', 'thu'], time: '07:45' }))
    await s.open(START)
    await s.runUntil(days(60), dailyNews(s.w))
    expect(s.sends.length).toBe(5)
    for (const x of s.sends) {
      expect(['mon', 'thu']).toContain(localWeekday(x.at, TZ))
      expect(localHhmm(x.at, TZ)).toBe('07:45')
    }
    // Opened Mon → day 1 is Tue, so the first is Thu; each later one is on or after its day.
    const d = s.sends.map((x) => dayDiff(START, x.at))
    expect(d[0]).toBe(3)
    for (let i = 1; i < d.length; i++) expect(d[i] - d[i - 1]).toBeGreaterThanOrEqual(2 ** i)
  })

  for (const tz of ['Europe/Berlin', 'Asia/Tokyo', 'America/Los_Angeles']) {
    it(`in their own timezone (${tz}), across DST`, async () => {
      const start = zonedInstant(2027, 3, 1, 9, 0, tz)
      const s = sim(start, settings({ tz, time: '19:00' }))
      await s.open(start)
      await s.runUntil(new Date(start.getTime() + 50 * DAY), dailyNews(s.w))
      expect(s.sends.map((x) => dayDiff(start, x.at, tz))).toEqual([1, 3, 7, 15, 31])
      for (const x of s.sends) expect(localHhmm(x.at, tz)).toBe('19:00')
    })
  }

  it('push off sends nothing, and parks the schedule', async () => {
    const s = sim(START, settings({ push: false }))
    await s.open(START)
    await s.runUntil(days(40), dailyNews(s.w))
    expect(s.sends).toEqual([])
    expect(s.sender.sent).toEqual([])
    expect(s.w.reminderState.u_me.nextAt).toBeNull()
  })

  it('turning push off parks a running schedule; turning it on starts fresh', async () => {
    const s = sim()
    await s.open(START)
    await s.runUntil(days(2), dailyNews(s.w))
    expect(s.sends).toHaveLength(1)
    await s.setSettings(settings({ push: false }))
    expect(s.w.reminderState.u_me.nextAt).toBeNull()
    await s.runUntil(days(10), dailyNews(s.w))
    expect(s.sends).toHaveLength(1)
    const on = s.now
    await s.setSettings(settings())
    expect(s.w.reminderState.u_me.gapDays).toBe(1)
    await s.runUntil(days(14), dailyNews(s.w))
    expect(s.sends.filter((x) => x.at > on).map((x) => dayDiff(on, x.at))).toEqual([1, 3])
  })

  it('no device, or no days chosen: nothing is sent', async () => {
    for (const st of [settings({}, []), settings({ days: [] })]) {
      const s = sim(START, st)
      await s.open(START)
      s.w.reminderState.u_me.nextAt = days(1).toISOString()
      await s.runUntil(days(20), dailyNews(s.w))
      expect(s.sends).toEqual([])
    }
  })

  it('without any settings the schedule is parked', async () => {
    const s = sim(START, null)
    await s.open(START)
    expect(s.w.reminderState.u_me.nextAt).toBeNull()
  })
})

describe('something new, or nothing', () => {
  it('nothing new: no send, and the backoff does not move', async () => {
    const s = sim()
    await s.open(START)
    await s.runUntil(days(20))
    expect(s.sends).toEqual([])
    expect(s.w.reminderState.u_me).toMatchObject({ gapDays: 1, stopped: false, lastSentAt: null })
    // Something new on day 20 → the next chosen time, and only then the gap doubles.
    mayaPosts(s.w, s.now, 'Whip variations')
    await s.runUntil(days(21))
    expect(s.sends).toHaveLength(1)
    expect(s.sends[0].msg.body).toContain('Maya')
    expect(s.sends[0].msg.body).toContain('Whip variations')
    expect(s.w.reminderState.u_me.gapDays).toBe(2)
  })

  it('never repeats news already sent: the next one needs something newer', async () => {
    const s = sim()
    await s.open(START)
    mayaPosts(s.w, new Date(START.getTime() + 3600_000), 'Only once')
    await s.runUntil(days(20))
    expect(s.sends).toHaveLength(1)
  })

  it('priority: a friend’s item or circuit, then an event tonight', async () => {
    const s = sim()
    await s.open(START)
    const thu = zonedInstant(2027, 1, 7, 18, 30, TZ) // a Thursday: Bop Night is on
    s.w.events.ev_bop = BOP
    s.w.places.u_me = ['ev_bop']
    s.w.reminderState.u_me.nextAt = thu.toISOString()
    s.w.reminderState.u_me.lastOpenAt = new Date(thu.getTime() - DAY).toISOString()
    const due = () => ({ uid: 'u_me', state: structuredClone(s.w.reminderState.u_me) })
    const reset = () => { s.w.reminderState.u_me.nextAt = thu.toISOString() }

    await processOne(s.store, s.sender, due(), thu)
    expect(s.sender.sent.at(-1)!.msg).toMatchObject({ kind: 'event', url: '/e/ev_bop' })
    expect(s.sender.sent.at(-1)!.msg.body).toBe('Bop Night is on tonight at 8 pm. Fancy a warm-up first?')

    reset()
    s.w.circuits.c1 = { owner: { kind: 'user', id: 'u_jun' }, name: 'Anchor tour', published: true, createdAt: new Date(thu.getTime() - 3600_000).toISOString() }
    s.w.reminderState.u_me.lastSentAt = null
    await processOne(s.store, s.sender, due(), thu)
    expect(s.sender.sent.at(-1)!.msg).toMatchObject({ kind: 'circuit', url: '/s/u_jun' })

    reset()
    s.w.reminderState.u_me.gapDays = 1
    s.w.reminderState.u_me.lastSentAt = null
    // Pokes never send a push: they wait on the map.
    s.w.pokes.push({ from: 'u_maya', to: 'u_me', eventId: 'ev_bop', createdAt: new Date(thu.getTime() - 7200_000).toISOString() })
    await processOne(s.store, s.sender, due(), thu)
    expect(s.sender.sent.at(-1)!.msg.kind).not.toBe('poke')
  })

  it('ignores news from people they blocked, and unpublished circuits', async () => {
    const s = sim()
    await s.open(START)
    s.w.blocks.u_me = ['u_maya']
    mayaPosts(s.w, new Date(START.getTime() + 3600_000))
    s.w.circuits.c1 = { owner: { kind: 'user', id: 'u_jun' }, name: 'Draft', published: false, createdAt: new Date(START.getTime() + 3600_000).toISOString() }
    await s.runUntil(days(5))
    expect(s.sends).toEqual([])
  })
})

describe('sending', () => {
  it('prunes tokens FCM says are dead, and sends to the rest', async () => {
    const s = sim(START, settings({}, ['tok-a', 'dead-b']))
    await s.open(START)
    await s.runUntil(days(2), dailyNews(s.w))
    expect(s.sender.sent[0].tokens).toEqual(['tok-a', 'dead-b'])
    expect(s.w.settings.u_me.pushTokens).toEqual(['tok-a'])
  })

  it('two overlapping runs send once', async () => {
    const s = sim()
    await s.open(START)
    mayaPosts(s.w, new Date(START.getTime() + 3600_000))
    const at = zonedInstant(2027, 1, 5, 18, 30, TZ)
    const run = () => runReminders({ store: s.store, sender: s.sender, now: () => at })
    const [a, b] = await Promise.all([run(), run(), run()].slice(0, 2))
    expect(a.outcomes.sent + b.outcomes.sent).toBe(1)
    expect(s.sender.sent).toHaveLength(1)
  })

  it('a run catches up after an outage at the next chosen time, not hours late', async () => {
    const s = sim()
    await s.open(START)
    mayaPosts(s.w, new Date(START.getTime() + 3600_000))
    // The job was down all of day 1; it comes back at 23:00.
    const late = zonedInstant(2027, 1, 5, 23, 0, TZ)
    const r = await runReminders({ store: s.store, sender: s.sender, now: () => late })
    expect(r.outcomes.deferred).toBe(1)
    expect(s.sender.sent).toEqual([])
    expect(localDayKey(new Date(s.w.reminderState.u_me.nextAt!), TZ)).toBe('2027-01-06')
  })

  it('pages through many people, 500 at a time', async () => {
    const s = sim()
    const at = zonedInstant(2027, 1, 5, 18, 30, TZ)
    for (let i = 0; i < 1234; i++) {
      const uid = `p${String(i).padStart(5, '0')}`
      s.w.users[uid] = { displayName: `P${i}` }
      s.w.friendships.push(['u_maya', uid])
      s.w.settings[uid] = settings()
      s.w.reminderState[uid] = { gapDays: 1, nextAt: at.toISOString(), stopped: false, lastOpenAt: START.toISOString(), lastSentAt: null }
    }
    mayaPosts(s.w, new Date(START.getTime() + 3600_000))
    const r = await runReminders({ store: s.store, sender: s.sender, now: () => at })
    expect(r.pages).toBe(3)
    expect(r.outcomes.sent).toBe(1234)
  })
})

describe('settingsChange', () => {
  const on = settings()
  it('fresh on push on, on new days/time/zone, and on a first device', () => {
    expect(settingsChange(null, on)).toBe('fresh')
    expect(settingsChange(settings({ push: false }), on)).toBe('fresh')
    expect(settingsChange(on, settings({ time: '09:00' }))).toBe('fresh')
    expect(settingsChange(on, settings({ days: ['mon'] }))).toBe('fresh')
    expect(settingsChange(on, settings({ tz: 'Asia/Tokyo' }))).toBe('fresh')
    expect(settingsChange(settings({}, []), on)).toBe('fresh')
  })
  it('park on push off; nothing for a token refresh', () => {
    expect(settingsChange(on, settings({ push: false }))).toBe('park')
    expect(settingsChange(on, null)).toBe('park')
    expect(settingsChange(on, settings({}, ['tok-1', 'tok-2']))).toBeNull()
    expect(settingsChange(settings({ push: false }), settings({ push: false, time: '09:00' }))).toBeNull()
    expect(settingsChange(null, null)).toBeNull()
  })
})
