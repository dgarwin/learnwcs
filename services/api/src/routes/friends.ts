// POST /friends {handle | code, via}: makes friendships/{a_b} (sorted uids)
// once. Both sides see it, since rules check that document. Idempotent.
import { Hono } from 'hono'
import { AddFriendReq, friendshipId } from '@8bit/shared'
import type { AddFriendRes, FriendshipDoc } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { alreadyExists, publicProfile, uidOfHandle } from './common.ts'

/** A dance-card code is the handle as printed: any case, maybe with an @, or the whole /u/ link. */
export function handleFromCode(code: string): string {
  const s = code.trim()
  const link = /\/u\/([^/?#]+)/.exec(s)
  return (link ? link[1] : s).replace(/^@/, '').toLowerCase()
}

export const friendRoutes = new Hono<Env>().post('/friends', async (c) => {
  const req = await body(c, AddFriendReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  const handle = req.handle ?? handleFromCode(req.code!)
  const other = await uidOfHandle(db, handle)
  if (!other) throw new HttpError('not_found', `no one is called @${handle}`)
  if (other === uid) throw new HttpError('bad_request', 'you cannot add yourself as a friend')

  const [mine, theirs] = await Promise.all([
    db.doc(`users/${uid}/blocks/${other}`).get(),
    db.doc(`users/${other}/blocks/${uid}`).get(),
  ])
  if (mine.exists || theirs.exists) throw new HttpError('forbidden', 'you cannot add this dancer')

  const friend = await publicProfile(db, other)
  const id = friendshipId(uid, other)
  const [a, b] = uid < other ? [uid, other] : [other, uid]
  const doc: FriendshipDoc = { a, b, via: req.via, createdAt: now().toISOString() }
  let created = true
  try {
    await db.doc(`friendships/${id}`).create(doc)
  } catch (err) {
    if (!alreadyExists(err)) throw err
    created = false
  }
  return c.json({ friendshipId: id, friend, created } satisfies AddFriendRes)
})
