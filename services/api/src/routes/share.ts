// WS-LAUNCH: opaque share ids for the og pictures that would otherwise be
// addressed by uid. POST /share/ids gives the caller a random, stable id for
// their friends board picture (/img/board/friends-<id>.png), so nobody can
// walk uids to see who someone's friends are. shareIds/{id} maps it back for
// the og service; users/{uid}/private/share remembers it. Both are api only.
import { randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import type { Env } from '../http.ts'

export interface ShareIdsRes {
  /** The og board id for my friends board: friends-<opaque>. */
  board: string
}

export const shareRoutes = new Hono<Env>().post('/share/ids', async (c) => {
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const ref = db.doc(`users/${uid}/private/share`)
  const id = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref)
    const have = s.exists ? (s.get('board') as unknown) : undefined
    if (typeof have === 'string') return have
    const fresh = `sb${randomBytes(16).toString('hex')}`
    const at = now().toISOString()
    tx.set(ref, { board: fresh, createdAt: at })
    tx.set(db.doc(`shareIds/${fresh}`), { uid, kind: 'board', createdAt: at })
    return fresh
  })
  return c.json({ board: `friends-${id}` } satisfies ShareIdsRes)
})
