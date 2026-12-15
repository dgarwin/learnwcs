// WS-ANALYTICS: the journey funnel by entry route, as a plain function over
// event rows. It is the same logic as infra/analytics/funnel.sql (the
// BigQuery query), and services/api/test/analytics-funnel.test.ts checks the
// two agree on the same fixtures.
//
// A user reaches step k when they have step k and every step before it, each
// no earlier than the one before (the time of a step is its first
// occurrence). A user's entry is the entry on their link_opened, else the
// smallest entry on any of their events (the app stamps one entry per device,
// so these agree in practice); anything else counts as 'unknown'.
import { ENTRIES, FUNNEL_STEPS, type Entry, type FunnelStep } from './analyticsEvents.ts'

export interface FunnelRow {
  uid: string
  name: string
  /** ISO time. */
  ts: string
  entry: string | null
}

export type FunnelCounts = Record<FunnelStep, number>
export type Funnel = Partial<Record<Entry | 'unknown', FunnelCounts>>

const zero = (): FunnelCounts => Object.fromEntries(FUNNEL_STEPS.map((s) => [s, 0])) as FunnelCounts

export function funnel(rows: FunnelRow[]): Funnel {
  const users = new Map<string, { at: Partial<Record<FunnelStep, number>>; entry?: string; anyEntry?: string }>()
  const steps = new Set<string>(FUNNEL_STEPS)
  for (const r of rows) {
    const t = Date.parse(r.ts)
    const u = users.get(r.uid) ?? { at: {} }
    users.set(r.uid, u)
    if (r.entry && (u.anyEntry === undefined || r.entry < u.anyEntry)) u.anyEntry = r.entry
    if (!steps.has(r.name)) continue
    const s = r.name as FunnelStep
    if (u.at[s] === undefined || t < u.at[s]!) u.at[s] = t
    if (s === 'link_opened' && r.entry && (u.entry === undefined || r.entry < u.entry)) u.entry = r.entry
  }
  const out: Funnel = {}
  for (const u of users.values()) {
    const raw = u.entry ?? u.anyEntry
    const entry = raw && (ENTRIES as readonly string[]).includes(raw) ? (raw as Entry) : 'unknown'
    const counts = (out[entry] ??= zero())
    let prev = -Infinity
    for (const s of FUNNEL_STEPS) {
      const t = u.at[s]
      if (t === undefined || t < prev) break
      counts[s]++
      prev = t
    }
  }
  return out
}
