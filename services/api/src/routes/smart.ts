// Smart training.
//  POST /smart/pick  {mode:'ask'}: turns what the dancer wrote into filters
//    (tags from the ones given, and how drills felt): the model
//    (smart/model.ts), else the word match (wordFilters). {mode:'start'}: they
//    hit OK on these drills; added to the ask's record, or a record of its own.
//  POST /smart/skip  a drill skipped in a Smart training session.
//  GET  /smart/skips how often you skipped each drill, for the app's sorting.
// Every pick is kept in smartPicks (what was asked, the filters it became,
// what was started, how, which prompt) and skips are added to it, so it can be
// tuned later.
import { Hono } from 'hono'
import { FieldValue } from 'firebase-admin/firestore'
import { SmartPickReq, SmartSkipReq, cleanFilters, wordFilters, type SmartFilters, type SmartPickDoc, type SmartPickRes, type SmartSkipsDoc, type SmartSkipsRes } from '@8bit/shared'
import { body, type Env } from '../http.ts'
import type { SmartModel } from '../smart/model.ts'

export function smartRoutes(model: () => SmartModel | null) {
  return new Hono<Env>()
    .post('/smart/pick', async (c) => {
      const req = await body(c, SmartPickReq)
      const { db, now, log } = c.var.deps
      const uid = c.get('uid')
      const picks = db.collection('smartPicks')
      if (req.mode === 'start') {
        const kept = { filters: req.filters, shown: req.shown, given: req.given, startedAt: now().toISOString() }
        if (req.pickId) {
          const ref = picks.doc(req.pickId)
          const done = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref)
            if (!snap.exists || snap.get('uid') !== uid) return false
            tx.update(ref, kept)
            return true
          })
          if (done) return c.json({ pickId: ref.id, filters: req.filters } satisfies SmartPickRes)
        }
        const ref = picks.doc()
        await ref.create({ uid, source: req.source, ...kept, at: now().toISOString() } satisfies SmartPickDoc)
        return c.json({ pickId: ref.id, filters: req.filters } satisfies SmartPickRes)
      }
      const started = Date.now()
      const tags = [...new Set(req.tags)]
      const m = model()
      let filled: SmartFilters | null = null
      let why: string | undefined
      if (m) {
        try {
          const answer = await m.fill(req.ask, req.source, tags)
          filled = cleanFilters(answer, tags)
          why = answer.why.trim().slice(0, 300) || undefined
        } catch (err) {
          log({ severity: 'WARNING', message: `smart pick fell back to words: ${(err as Error).message}` })
        }
      }
      const how = filled ? 'model' : 'words'
      filled ??= wordFilters(req.ask, tags)
      const doc: SmartPickDoc = {
        uid,
        source: req.source,
        ask: req.ask,
        filled,
        how,
        ...(how === 'model' && m ? { model: m.name, promptVersion: m.promptVersion } : {}),
        ...(why && how === 'model' ? { why } : {}),
        ms: Date.now() - started,
        at: now().toISOString(),
      }
      const ref = picks.doc()
      await ref.create(doc)
      return c.json({ pickId: ref.id, filters: filled, how, ...(doc.why ? { why: doc.why } : {}) } satisfies SmartPickRes)
    })
    .post('/smart/skip', async (c) => {
      const req = await body(c, SmartSkipReq)
      const { db } = c.var.deps
      const uid = c.get('uid')
      await db.collection('smartSkips').doc(uid).set({ counts: { [req.id]: FieldValue.increment(1) } }, { merge: true })
      if (req.pickId) {
        const pick = db.collection('smartPicks').doc(req.pickId)
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(pick)
          if (snap.exists && snap.get('uid') === uid) tx.update(pick, { skipped: FieldValue.arrayUnion(req.id) })
        })
      }
      return c.json({ ok: true as const })
    })
    .get('/smart/skips', async (c) => {
      const snap = await c.var.deps.db.collection('smartSkips').doc(c.get('uid')).get()
      const counts = (snap.data() as SmartSkipsDoc | undefined)?.counts ?? {}
      return c.json({ skips: counts } satisfies SmartSkipsRes)
    })
}
