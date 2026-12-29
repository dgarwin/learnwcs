// POST /me/first-friend: Tom, everyone's first friend (packages/shared tom.ts).
// A project that doesn't have Tom yet gets him written first: his profile,
// his handle (unless a real dancer already holds "tom") and the one thing in
// his studio, a drill on his mat. Then the friendship, once: a second call
// changes nothing. Nobody starts the game alone.
import { Hono } from 'hono'
import { FirstFriendReq, TOM_HANDLE, TOM_ITEM, TOM_UID, friendshipId, tomItem, tomUser } from '@8bit/shared'
import type { AddFriendRes, FriendshipDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { publicProfile } from './common.ts'

export const firstFriendRoutes = new Hono<Env>().post('/me/first-friend', async (c) => {
  await body(c, FirstFriendReq)
  const uid = c.get('uid')
  if (uid === TOM_UID) throw new HttpError('bad_request', 'Tom is already his own friend')
  const { db, now } = c.var.deps
  const userRef = db.doc(`users/${uid}`)
  const tomRef = db.doc(`users/${TOM_UID}`)
  const handleRef = db.doc(`handles/${TOM_HANDLE}`)
  const itemRef = db.doc(`items/${TOM_ITEM}`)
  const id = friendshipId(uid, TOM_UID)
  const friendRef = db.doc(`friendships/${id}`)

  const created = await db.runTransaction(async (tx) => {
    const [user, tom, handle, item, friend] = await Promise.all([tx.get(userRef), tx.get(tomRef), tx.get(handleRef), tx.get(itemRef), tx.get(friendRef)])
    if (!user.exists) throw new HttpError('bad_request', 'make your dancer first')
    if (!tom.exists) tx.create(tomRef, tomUser())
    if (!handle.exists) tx.create(handleRef, { uid: TOM_UID })
    // His drill, written or brought up to date (it changed once already).
    const want = tomItem()
    if (!item.exists || item.get('title') !== want.title || item.get('url') !== want.url) tx.set(itemRef, want)
    if (friend.exists) return false
    const [a, b] = uid < TOM_UID ? [uid, TOM_UID] : [TOM_UID, uid]
    const doc: FriendshipDoc = { a, b, via: 'link', createdAt: now().toISOString() }
    tx.create(friendRef, doc)
    return true
  })
  const friend = await publicProfile(db, TOM_UID)
  return c.json({ friendshipId: id, friend, created } satisfies AddFriendRes)
})
