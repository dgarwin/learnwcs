// The reminder job against the Firestore emulator: seeded people, the real
// Firestore store and a recording push sender. Plus the load run: N people
// (1,000 by default, REMIND_LOAD_N=10000 for the full check) in under 5 minutes.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ReminderStateDoc } from '@8bit/shared'
import { zonedInstant } from '../src/reminders/align.ts'
import { firestoreStore } from '../src/reminders/firestore.ts'
import { handleOpened, handleSettingsWritten, runReminders } from '../src/reminders/job.ts'
import { memorySender } from '../src/reminders/memory.ts'
import { BOP, TZ, settings } from './world.ts'
import { hasEmulator, harness, rand, seedPeople, type Harness } from './emu.ts'

// Each test uses its own moment far apart, so states other tests seeded are never due in it.
const DAY = 86_400_000

describe.skipIf(!hasEmulator)('reminders job (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  it('sends to due people with something new, and only them', async () => {
    const at = zonedInstant(2031, 2, 4, 18, 30, TZ) // a Tuesday
    const due = at.toISOString()
    const open = new Date(at.getTime() - DAY).toISOString()
    const state = (over: Partial<ReminderStateDoc> = {}): ReminderStateDoc =>
      ({ gapDays: 1, nextAt: due, stopped: false, lastOpenAt: open, lastSentAt: null, ...over })
    const id = rand(6)
    const star = `star_${id}`
    const u = (s: string) => `${s}_${id}`
    await seedPeople(h.db, [
      { uid: star, name: 'Maya' },
      { uid: u('news'), settings: settings({}, ['tok-1', 'dead-2']), state: state(), friends: [star] },
      { uid: u('poked'), settings: settings(), state: state(), friends: [star] },
      { uid: u('event'), settings: settings(), state: state() },
      { uid: u('quiet'), settings: settings(), state: state() },
      { uid: u('off'), settings: settings({ push: false }), state: state(), friends: [star] },
      { uid: u('notday'), settings: settings({ days: ['mon'] }), state: state(), friends: [star] },
      { uid: u('later'), settings: settings(), state: state({ nextAt: new Date(at.getTime() + 3600_000).toISOString() }), friends: [star] },
      { uid: u('stopped'), settings: settings(), state: state({ stopped: true, nextAt: null, gapDays: null }), friends: [star] },
    ])
    await h.db.collection('items').add({
      owner: { kind: 'user', id: star }, type: 'video', title: 'Sugar push, slow', tags: [], inStudio: true,
      visibility: 'friends', createdAt: new Date(at.getTime() - 3600_000).toISOString(),
    })
    await h.db.collection('pokes').add({ from: star, to: u('poked'), createdAt: new Date(at.getTime() - 600_000).toISOString() })
    // Thursday Bop Night, for the event person, whose slot is a Thursday.
    await h.db.doc(`events/ev_${id}`).set({ ...BOP, schedule: 'FREQ=WEEKLY;BYDAY=TU' })
    await h.db.doc(`users/${u('event')}/places/ev_${id}`).set({ addedAt: open, via: 'qr' })

    const sender = memorySender()
    const sentTo: string[] = []
    const r = await runReminders({ store: firestoreStore(h.db), sender, now: () => at, onSend: (uid) => sentTo.push(uid) })
    expect(sentTo.sort()).toEqual([u('event'), u('news'), u('poked')].sort())
    expect(sender.sent).toHaveLength(3)
    expect(r.outcomes.error).toBe(0)

    const get = async (uid: string) => ReminderStateDoc.parse((await h.db.doc(`users/${uid}/private/reminderState`).get()).data())
    expect(await get(u('news'))).toMatchObject({ gapDays: 2, lastSentAt: due, stopped: false })
    expect((await get(u('news'))).nextAt).toBe(zonedInstant(2031, 2, 6, 18, 30, TZ).toISOString())
    // Dead token pruned
    expect((await h.db.doc(`users/${u('news')}/private/settings`).get()).get('pushTokens')).toEqual(['tok-1'])
    // Poke message names Maya
    expect(sender.sent.find((s) => s.msg.kind === 'poke')!.msg.body).toBe('Maya poked you. Say hi?')
    expect(sender.sent.find((s) => s.msg.kind === 'event')!.msg.body).toContain('Bop Night')
    // Nothing new: not sent, backoff unchanged, retried at the next chosen time
    expect(await get(u('quiet'))).toMatchObject({ gapDays: 1, lastSentAt: null, nextAt: zonedInstant(2031, 2, 5, 18, 30, TZ).toISOString() })
    expect(await get(u('off'))).toMatchObject({ nextAt: null, gapDays: 1 })
    expect((await get(u('notday'))).nextAt).toBe(zonedInstant(2031, 2, 10, 18, 30, TZ).toISOString())
    expect((await get(u('later'))).nextAt).toBe(new Date(at.getTime() + 3600_000).toISOString())

    // A second run at the same moment sends nothing more.
    const again = await runReminders({ store: firestoreStore(h.db), sender, now: () => at })
    expect(again.outcomes.sent).toBe(0)
    expect(sender.sent).toHaveLength(3)
  })

  it('overlapping runs never double-send (transaction claim)', async () => {
    const at = zonedInstant(2032, 5, 4, 18, 30, TZ)
    const id = rand(6)
    const star = `star_${id}`
    const people = Array.from({ length: 40 }, (_, i) => ({
      uid: `ov${i}_${id}`, settings: settings(), friends: [star],
      state: { gapDays: 1, nextAt: at.toISOString(), stopped: false, lastOpenAt: new Date(at.getTime() - DAY).toISOString(), lastSentAt: null },
    }))
    await seedPeople(h.db, [{ uid: star, name: 'Jun' }, ...people])
    await h.db.collection('items').add({
      owner: { kind: 'user', id: star }, type: 'drill', title: 'Anchor', tags: [], inStudio: true, visibility: 'friends',
      createdAt: new Date(at.getTime() - 3600_000).toISOString(),
    })
    const sender = memorySender()
    const runs = await Promise.all([1, 2, 3].map(() => runReminders({ store: firestoreStore(h.db), sender, now: () => at, concurrency: 10 })))
    expect(runs.reduce((s, r) => s + r.outcomes.sent, 0)).toBe(40)
    expect(sender.sent).toHaveLength(40)
  })

  it('app opens and settings changes set a fresh schedule', async () => {
    const uid = `open_${rand(6)}`
    const now = zonedInstant(2033, 1, 3, 11, 0, TZ)
    await seedPeople(h.db, [{ uid, settings: settings() }])
    const store = firestoreStore(h.db)
    const s = await handleOpened(store, uid, now)
    expect(s).toMatchObject({ gapDays: 1, stopped: false, lastOpenAt: now.toISOString(), nextAt: zonedInstant(2033, 1, 4, 18, 30, TZ).toISOString() })
    expect(await handleSettingsWritten(store, uid, settings(), settings({ push: false }), now)).toBe('park')
    expect((await store.getState(uid))!.nextAt).toBeNull()
    expect(await handleSettingsWritten(store, uid, settings({ push: false }), settings({ time: '08:00' }), now)).toBe('fresh')
    expect((await store.getState(uid))!.nextAt).toBe(zonedInstant(2033, 1, 4, 8, 0, TZ).toISOString())
  })
})

const LOAD_N = Number(process.env.REMIND_LOAD_N ?? 1000)

describe.skipIf(!hasEmulator)(`reminders load (${LOAD_N} people, emulator)`, () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  it(`a run over ${LOAD_N} due people finishes in under 5 minutes`, { timeout: 900_000 }, async () => {
    const at = zonedInstant(2040, 6, 5, 18, 30, TZ)
    const id = rand(6)
    const stars = [`s1_${id}`, `s2_${id}`, `s3_${id}`]
    const open = new Date(at.getTime() - DAY).toISOString()
    const t0 = Date.now()
    await seedPeople(h.db, [
      ...stars.map((uid, i) => ({ uid, name: ['Maya', 'Jun', 'Coach Rio'][i] })),
      ...Array.from({ length: LOAD_N }, (_, i) => ({
        uid: `ld${String(i).padStart(5, '0')}_${id}`,
        settings: settings({}, [`tok-${i}`]),
        state: { gapDays: 1, nextAt: at.toISOString(), stopped: false, lastOpenAt: open, lastSentAt: null },
        // Two in three have a friend with news; the rest have nothing new.
        friends: i % 3 === 2 ? [] : [stars[i % 3]],
      })),
    ])
    for (const s of stars.slice(0, 2)) {
      await h.db.collection('items').add({
        owner: { kind: 'user', id: s }, type: 'video', title: 'New social footage', tags: [], inStudio: true,
        visibility: 'friends', createdAt: new Date(at.getTime() - 3600_000).toISOString(),
      })
    }
    const seedMs = Date.now() - t0
    const sender = memorySender()
    // Only this test's people count: states other suites left behind may be due too.
    const mine = { sent: 0 }
    // Time spent per store call, to see where a slow run goes.
    const spent: Record<string, { n: number; ms: number }> = {}
    const base = firestoreStore(h.db)
    const store = Object.fromEntries(Object.entries(base).map(([k, fn]) => [k, async (...a: unknown[]) => {
      const t = performance.now()
      try {
        return await (fn as (...x: unknown[]) => Promise<unknown>)(...a)
      } finally {
        const e = (spent[k] ??= { n: 0, ms: 0 })
        e.n++
        e.ms += performance.now() - t
      }
    }])) as unknown as typeof base
    const r = await runReminders({
      store, sender, now: () => at, concurrency: 100, budgetMs: 290_000,
      onSend: (uid) => { if (uid.endsWith(`_${id}`)) mine.sent++ },
    })
    process.stderr.write(`[reminders load] N=${LOAD_N} seed=${(seedMs / 1000).toFixed(1)}s run=${(r.ms / 1000).toFixed(1)}s pages=${r.pages} outcomes=${JSON.stringify(r.outcomes)}\n`)
    process.stderr.write(`[reminders load] store calls: ${Object.entries(spent).map(([k, v]) => `${k} n=${v.n} avg=${(v.ms / v.n).toFixed(1)}ms`).join(', ')}\n`)
    expect(r.scanned).toBeGreaterThanOrEqual(LOAD_N)
    expect(mine.sent).toBe(LOAD_N - Math.floor(LOAD_N / 3))
    expect(r.outcomes['nothing-new']).toBeGreaterThanOrEqual(Math.floor(LOAD_N / 3))
    expect(r.outcomes.error).toBe(0)
    expect(r.ms).toBeLessThan(300_000)
  })
})
