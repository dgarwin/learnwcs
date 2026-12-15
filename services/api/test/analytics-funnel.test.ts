// WS-ANALYTICS: the funnel by entry route. infra/analytics/funnel.sql (the
// BigQuery query) runs here on SQLite (node:sqlite, no install) over the
// same fixtures as the TypeScript version, and both must give the counts
// worked out by hand, then agree on a few hundred random users too.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { FUNNEL_STEPS, type FunnelStep } from '../src/routes/analyticsEvents.ts'
import { funnel, type Funnel, type FunnelRow } from '../src/routes/analyticsFunnel.ts'

// node:sqlite is loaded with require so Vite never tries to bundle it.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
const SQL = readFileSync(fileURLToPath(new URL('../../../infra/analytics/funnel.sql', import.meta.url)), 'utf8')

function runSql(rows: FunnelRow[]): Funnel {
  const db = new DatabaseSync(':memory:')
  db.exec("ATTACH ':memory:' AS analytics")
  // The BigQuery table's columns that the query reads (ts is a TIMESTAMP there; ISO text sorts the same here).
  db.exec('CREATE TABLE analytics.events (uid TEXT NOT NULL, name TEXT NOT NULL, ts TEXT NOT NULL, received_at TEXT, entry TEXT, props TEXT)')
  const ins = db.prepare('INSERT INTO analytics.events (uid, name, ts, received_at, entry, props) VALUES (?, ?, ?, ?, ?, ?)')
  for (const r of rows) ins.run(r.uid, r.name, r.ts, r.ts, r.entry, '{}')
  const out: Funnel = {}
  for (const row of db.prepare(SQL).all() as Record<string, unknown>[]) {
    out[row.entry as keyof Funnel] = Object.fromEntries(FUNNEL_STEPS.map((s) => [s, Number(row[s])])) as Record<FunnelStep, number>
  }
  db.close()
  return out
}

const T0 = Date.parse('2026-12-01T18:00:00.000Z')
const at = (min: number) => new Date(T0 + min * 60_000).toISOString()
/** A user who did the first n steps, a minute apart. */
function walk(uid: string, entry: string | null, n: number, start = 0): FunnelRow[] {
  return FUNNEL_STEPS.slice(0, n).map((name, i) => ({ uid, name, ts: at(start + i), entry }))
}
const counts = (...n: number[]) => Object.fromEntries(FUNNEL_STEPS.map((s, i) => [s, n[i] ?? 0]))

const FIXTURES: FunnelRow[] = [
  // Friend links: one all the way, one to first share, one to account.
  ...walk('f1', 'friend', 8),
  ...walk('f2', 'friend', 5),
  ...walk('f3', 'friend', 3),
  // A repeat of an early step later on changes nothing (the first one counts).
  { uid: 'f3', name: 'link_opened', ts: at(500), entry: 'friend' },
  // Posters: one reaches first scan; one skipped first_visit, so stops at account.
  ...walk('p1', 'poster', 6),
  ...walk('p2', 'poster', 3),
  { uid: 'p2', name: 'first_share', ts: at(10), entry: 'poster' },
  { uid: 'p2', name: 'first_scan', ts: at(11), entry: 'poster' },
  // Direct: one reaches day-2 return; one made a character before link_opened was logged (out of order: stops at 1).
  ...walk('d1', 'direct', 7),
  { uid: 'd2', name: 'character_made', ts: at(0), entry: 'direct' },
  { uid: 'd2', name: 'link_opened', ts: at(1), entry: 'direct' },
  { uid: 'd2', name: 'account', ts: at(2), entry: 'direct' },
  // No link_opened at all: counted under its entry, at zero.
  { uid: 'd3', name: 'account', ts: at(0), entry: 'direct' },
  // Feedback is not a funnel step.
  { uid: 'd1', name: 'feedback', ts: at(2), entry: 'direct' },
  // An unknown entry.
  ...walk('x1', 'billboard', 2),
  ...walk('x2', null, 1),
]

const EXPECTED: Funnel = {
  direct: counts(2, 1, 1, 1, 1, 1, 1, 0) as Record<FunnelStep, number>,
  friend: counts(3, 3, 3, 2, 2, 1, 1, 1) as Record<FunnelStep, number>,
  poster: counts(2, 2, 2, 1, 1, 1, 0, 0) as Record<FunnelStep, number>,
  unknown: counts(2, 1) as Record<FunnelStep, number>,
}

describe('funnel by entry route', () => {
  it('the TypeScript funnel gives the hand-worked counts', () => {
    expect(funnel(FIXTURES)).toEqual(EXPECTED)
  })

  it('infra/analytics/funnel.sql gives the same counts (on SQLite)', () => {
    expect(runSql(FIXTURES)).toEqual(EXPECTED)
  })

  it('the SQL and the TypeScript agree on 300 random users', () => {
    let seed = 42
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
    const entries = ['friend', 'poster', 'direct', null, 'other']
    const rows: FunnelRow[] = []
    for (let u = 0; u < 300; u++) {
      const entry = entries[Math.floor(rand() * entries.length)]
      for (const name of [...FUNNEL_STEPS, 'feedback']) {
        const times = Math.floor(rand() * 3) // 0, 1 or 2 of each
        for (let k = 0; k < times; k++) rows.push({ uid: `r${u}`, name, ts: at(Math.floor(rand() * 60)), entry })
      }
    }
    expect(runSql(rows)).toEqual(funnel(rows))
  })
})
