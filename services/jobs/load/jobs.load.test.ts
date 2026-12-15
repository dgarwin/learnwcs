// WS-LAUNCH load runs (Gate 3 "Load"), against the Firestore emulator:
//   - the reminders job over 10,000 seeded people, due now: under 5 minutes;
//   - the leaderboard job (runLeaderboards, what ranksRun calls) over 10,000
//     people with stats, days and sessions: under 2 minutes. One in ten has a
//     window to refresh and one in a hundred a day to heal (both far more than
//     a real hour sees). Heals run one at a time here: the emulator serialises
//     transactions that query, and 20 at once only time out on its locks.
// LOAD_N changes the size. Timings go to stderr and to
// load/results.json for the report.
import { writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { scoring, type DayDoc, type SessionDoc, type StatsDoc } from '@8bit/shared'
import { zonedInstant } from '../src/reminders/align.ts'
import { firestoreStore } from '../src/reminders/firestore.ts'
import { runReminders } from '../src/reminders/job.ts'
import { memorySender } from '../src/reminders/memory.ts'
import { runLeaderboards } from '../src/ranks/job.ts'
import { hasEmulator, harness, rand, seedPeople, userDoc, type Harness } from '../test/emu.ts'
import { TZ, settings } from '../test/world.ts'

const N = Number(process.env.LOAD_N ?? 10_000)
const DAY = 86_400_000
const results: Record<string, unknown> = { n: N, at: new Date().toISOString() }
const log = (line: string) => process.stderr.write(`[load] ${line}\n`)

/** Writes [path, data] pairs in batches of 500, a few batches at a time. */
async function writeAll(h: Harness, docs: [string, object][]) {
  const chunks: [string, object][][] = []
  for (let i = 0; i < docs.length; i += 500) chunks.push(docs.slice(i, i + 500))
  for (let i = 0; i < chunks.length; i += 4) {
    await Promise.all(chunks.slice(i, i + 4).map((c) => {
      const b = h.db.batch()
      for (const [p, d] of c) b.set(h.db.doc(p), d)
      return b.commit()
    }))
  }
}

describe.skipIf(!hasEmulator)(`jobs load (${N} people, emulator)`, () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    writeFileSync(new URL('./results.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`)
    await h?.close()
  })

  it(`reminders: one run over ${N} due people takes under 5 minutes`, async () => {
    const at = zonedInstant(2045, 3, 7, 18, 30, TZ)
    const id = rand(6)
    const stars = [`ls1_${id}`, `ls2_${id}`, `ls3_${id}`]
    const open = new Date(at.getTime() - DAY).toISOString()
    const t0 = Date.now()
    await seedPeople(h.db, [
      ...stars.map((uid) => ({ uid })),
      ...Array.from({ length: N }, (_, i) => ({
        uid: `lr${String(i).padStart(5, '0')}_${id}`,
        settings: settings({}, [`tok-${i}`]),
        state: { gapDays: 1, nextAt: at.toISOString(), stopped: false, lastOpenAt: open, lastSentAt: null },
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
    const mine = { sent: 0 }
    const r = await runReminders({
      store: firestoreStore(h.db), sender: memorySender(), now: () => at, concurrency: 100, budgetMs: 290_000,
      onSend: (uid) => { if (uid.endsWith(`_${id}`)) mine.sent++ },
    })
    results.reminders = { seedMs, runMs: r.ms, pages: r.pages, scanned: r.scanned, outcomes: r.outcomes }
    log(`reminders N=${N} seed=${(seedMs / 1000).toFixed(1)}s run=${(r.ms / 1000).toFixed(1)}s outcomes=${JSON.stringify(r.outcomes)}`)
    expect(r.outcomes.error).toBe(0)
    expect(mine.sent).toBe(N - Math.floor(N / 3))
    expect(r.ms).toBeLessThan(300_000)
  })

  it(`leaderboards: one ranksRun over ${N} people takes under 2 minutes`, async () => {
    const now = new Date('2045-03-08T15:00:00Z')
    const today = scoring.localDay(now, TZ)
    const yesterday = scoring.addDays(today, -1)
    const id = rand(6)
    const docs: [string, object][] = []
    for (let i = 0; i < N; i++) {
      const uid = `lb${String(i).padStart(5, '0')}_${id}`
      const seconds = 60 + (i % 20) * 60
      const day: DayDoc = { seconds: Math.min(seconds, 1200), rawSeconds: seconds }
      // One in ten has stats from yesterday, so the run recomputes their window.
      const stats: StatsDoc = {
        days28: 1 + (i % 28), minutes28: 1 + (i % 500),
        updatedAt: i % 10 === 0 ? new Date(now.getTime() - DAY).toISOString() : now.toISOString(),
      }
      const s: SessionDoc = { startedAt: `${yesterday}T23:00:00.000Z`, seconds, kind: 'log', items: [], tz: TZ }
      docs.push([`users/${uid}`, { ...userDoc(`Dancer ${i}`), homeScene: i % 2 ? 'dc' : 'nyc' }])
      docs.push([`users/${uid}/private/settings`, settings()])
      docs.push([`users/${uid}/public/stats`, stats])
      // One in a hundred has a day the trigger missed: the run heals it from the session.
      const sessionDay = scoring.localDay(s.startedAt, TZ)
      docs.push([`users/${uid}/days/${sessionDay}`, i % 100 === 0 ? { seconds: 0, rawSeconds: 0 } : day])
      docs.push([`users/${uid}/sessions/s1`, s])
    }
    const t0 = Date.now()
    await writeAll(h, docs)
    const seedMs = Date.now() - t0
    const r = await runLeaderboards(h.db, now, () => {}, { healConcurrency: 1 })
    results.leaderboards = { seedMs, runMs: r.ms, people: r.people, healed: r.healed, refreshed: r.refreshed, boards: r.boards }
    log(`leaderboards N=${N} seed=${(seedMs / 1000).toFixed(1)}s run=${(r.ms / 1000).toFixed(1)}s people=${r.people} healed=${r.healed} refreshed=${r.refreshed} boards=${r.boards.join(',')}`)
    expect(r.people).toBeGreaterThanOrEqual(N)
    expect(r.healed).toBeGreaterThanOrEqual(Math.floor(N / 100))
    expect(r.boards).toEqual(expect.arrayContaining(['global', 'scene:dc', 'scene:nyc']))
    expect(r.ms).toBeLessThan(120_000)
  })
})
