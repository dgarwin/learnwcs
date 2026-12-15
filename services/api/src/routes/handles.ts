// POST /handles/claim: a unique handle, claimed in a transaction on
// handles/{handle}. Claiming the handle you already have is fine; claiming a
// new one releases the old one and updates your profile.
import { Hono } from 'hono'
import { ClaimHandleReq } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

export const handleRoutes = new Hono<Env>().post('/handles/claim', async (c) => {
  const { handle } = await body(c, ClaimHandleReq)
  const uid = c.get('uid')
  const { db } = c.var.deps
  const ref = db.doc(`handles/${handle}`)
  const userRef = db.doc(`users/${uid}`)
  try {
    await db.runTransaction(async (tx) => {
      const [h, user, mine] = await Promise.all([
        tx.get(ref),
        tx.get(userRef),
        tx.get(db.collection('handles').where('uid', '==', uid)),
      ])
      const owner = h.exists ? (h.get('uid') as string) : undefined
      if (owner && owner !== uid) throw new HttpError('conflict', `@${handle} is taken`)
      for (const d of mine.docs) if (d.id !== handle) tx.delete(d.ref)
      if (!h.exists) tx.create(ref, { uid })
      if (user.exists && user.get('handle') !== handle) tx.update(userRef, { handle })
    })
  } catch (err) {
    if (err instanceof HttpError) throw err
    // Lost a race the transaction could not retry its way out of: the handle
    // now belongs to whoever won, which is only fine if that is us.
    const now = await ref.get()
    if (now.exists && now.get('uid') !== uid) throw new HttpError('conflict', `@${handle} is taken`)
    if (!now.exists) throw err
  }
  return c.json({ handle })
})
