// WS-ANALYTICS: POST /analytics {events: [...]}, the collector for journey
// funnel events and the feedback answer.
//
// - Signed-in callers only (anonymous Firebase users count: most of the
//   funnel happens before the account is linked). The uid comes from the ID
//   token, never from the body.
// - At most 50 events a batch, names from the allowlist, strict props
//   (analyticsEvents.ts). Rate-limited like every other route.
// - Each event name is written at most once per user: repeats are dropped
//   and counted in `duplicates`.
import { Hono } from 'hono'
import { body, type Env } from '../http.ts'
import { AnalyticsBatch, type AnalyticsRes, type EventName, type EventRow } from './analyticsEvents.ts'
import type { AnalyticsDeps } from './analyticsSink.ts'

export function analyticsRoutes(deps: () => AnalyticsDeps) {
  return new Hono<Env>().post('/analytics', async (c) => {
    const req = await body(c, AnalyticsBatch)
    const uid = c.get('uid')
    const { sink, firsts } = deps()
    const received = c.var.deps.now().toISOString()

    // The first of each name in this batch; later ones in the same batch are repeats too.
    const byName = new Map<EventName, (typeof req.events)[number]>()
    for (const e of req.events) if (!byName.has(e.name)) byName.set(e.name, e)
    const fresh = await firsts.claim(uid, [...byName.keys()], received)

    const rows: EventRow[] = [...byName.values()]
      .filter((e) => fresh.has(e.name))
      .map((e) => ({ uid, name: e.name, ts: new Date(e.at).toISOString(), received_at: received, entry: e.entry, props: JSON.stringify(e.props ?? {}) }))
    try {
      await sink.insert(rows)
    } catch (err) {
      await firsts.release(uid, [...fresh]).catch(() => {})
      throw err
    }
    return c.json({ ok: true, accepted: rows.length, duplicates: req.events.length - rows.length } satisfies AnalyticsRes)
  })
}
