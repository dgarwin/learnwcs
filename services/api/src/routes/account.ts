// WS-LAUNCH: DELETE /account. Deletes everything that is yours: your profile
// and everything under it (settings, library, drills, sessions, days, places,
// blocks, stats), your handle, your items and circuits, your friendships,
// pokes to and from you, your nearby entry, your Local board location and
// board, your share ids, and finally your
// sign-in. Reports you sent stay with the moderators, without your profile.
// Check-ins expire on their own within hours (TTL).
import { Hono } from 'hono'
import type { Firestore, Query } from 'firebase-admin/firestore'
import type { Env } from '../http.ts'

async function deleteQuery(db: Firestore, q: Query): Promise<number> {
  let n = 0
  for (;;) {
    const snap = await q.limit(400).get()
    if (snap.empty) return n
    const batch = db.batch()
    for (const d of snap.docs) batch.delete(d.ref)
    await batch.commit()
    n += snap.size
    if (snap.size < 400) return n
  }
}

export async function deleteAccount(db: Firestore, uid: string): Promise<void> {
  const me = await db.doc(`users/${uid}`).get()
  const handle = me.exists ? (me.get('handle') as unknown) : undefined
  const share = await db.doc(`users/${uid}/private/share`).get()
  const board = share.exists ? (share.get('board') as unknown) : undefined
  await Promise.all([
    deleteQuery(db, db.collection('items').where('owner.kind', '==', 'user').where('owner.id', '==', uid)),
    deleteQuery(db, db.collection('circuits').where('owner.kind', '==', 'user').where('owner.id', '==', uid)),
    deleteQuery(db, db.collection('friendships').where('a', '==', uid)),
    deleteQuery(db, db.collection('friendships').where('b', '==', uid)),
    deleteQuery(db, db.collection('pokes').where('from', '==', uid)),
    deleteQuery(db, db.collection('bugReports').where('from', '==', uid)),
    deleteQuery(db, db.collection('shares').where('owner', '==', uid)),
    deleteQuery(db, db.collection('pokes').where('to', '==', uid)),
    db.doc(`nearby/${uid}`).delete(),
    db.doc(`locations/${uid}`).delete(),
    db.doc(`leaderboards/local-${uid}`).delete(),
    typeof board === 'string' ? db.doc(`shareIds/${board}`).delete() : null,
  ])
  // Only release the handle if it is still mine.
  if (typeof handle === 'string') {
    await db.runTransaction(async (tx) => {
      const h = await tx.get(db.doc(`handles/${handle}`))
      if (h.exists && h.get('uid') === uid) tx.delete(h.ref)
    })
  }
  await db.recursiveDelete(db.doc(`users/${uid}`))
}

export const accountRoutes = new Hono<Env>().delete('/account', async (c) => {
  const uid = c.get('uid')
  const { db, auth, log } = c.var.deps
  await deleteAccount(db, uid)
  if (auth.deleteUser) {
    try {
      await auth.deleteUser(uid)
    } catch (err) {
      // The data is gone either way; a leftover sign-in has nothing behind it.
      log({ severity: 'WARNING', message: 'account: auth user not deleted', uid, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return c.json({ ok: true as const })
})
