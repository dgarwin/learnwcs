// Smart training.
//  POST /smart/pick  {mode:'ask'}: picks up to 3 of the given drills for what
//    the dancer described: the model (smart/model.ts) when there's a key, else
//    the word match (wordPick). {mode:'decide'}: the app already chose (Decide
//    for me); this only keeps the record.
//  POST /smart/skip  a drill skipped in a Smart training session.
//  GET  /smart/skips how often you skipped each drill, for the app's picking.
// Every pick is kept in smartPicks (what was asked, what was given, how, which
// prompt) and skips are added to it, so the picking can be tuned later.
import { Hono } from 'hono'
import { FieldValue } from 'firebase-admin/firestore'
import { SMART_PICKS, SmartPickReq, SmartSkipReq, wordPick, type SmartPickDoc, type SmartPickRes, type SmartSkipsDoc, type SmartSkipsRes } from '@8bit/shared'
import { body, type Env } from '../http.ts'
import type { SmartModel } from '../smart/model.ts'

export function smartRoutes(model: () => SmartModel | null) {
  return new Hono<Env>()
    .post('/smart/pick', async (c) => {
      const req = await body(c, SmartPickReq)
      const { db, now, log } = c.var.deps
      const uid = c.get('uid')
      const started = Date.now()
      let doc: SmartPickDoc
      if (req.mode === 'decide') {
        doc = { uid, mode: 'decide', source: req.source, candidates: 0, given: req.given, how: 'decide', at: now().toISOString() }
      } else {
        const byId = new Map(req.candidates.map((x) => [x.id, x]))
        const m = model()
        let ids: string[] | null = null
        let why: string | undefined
        if (m) {
          try {
            const answer = await m.pick(req.ask, req.source, [...byId.values()])
            ids = [...new Set(answer.ids)].filter((id) => byId.has(id)).slice(0, SMART_PICKS)
            why = answer.why.trim().slice(0, 300) || undefined
          } catch (err) {
            log({ severity: 'WARNING', message: `smart pick fell back to words: ${(err as Error).message}` })
          }
        }
        const how = ids ? 'model' : 'words'
        ids ??= wordPick(req.ask, [...byId.values()])
        doc = {
          uid,
          mode: 'ask',
          source: req.source,
          ask: req.ask,
          candidates: byId.size,
          given: ids.map((id) => ({ id, title: byId.get(id)!.title, from: byId.get(id)!.from })),
          how,
          ...(how === 'model' && m ? { model: m.name, promptVersion: m.promptVersion } : {}),
          ...(why && how === 'model' ? { why } : {}),
          ms: Date.now() - started,
          at: now().toISOString(),
        }
      }
      const ref = db.collection('smartPicks').doc()
      await ref.create(doc)
      return c.json({ pickId: ref.id, ids: doc.given.map((g) => g.id), how: doc.how, ...(doc.why ? { why: doc.why } : {}) } satisfies SmartPickRes)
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
