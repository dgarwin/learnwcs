// POST /pokes {to, eventId?}: a gentle nudge to a friend ("Maya poked you
// from Bop Night"). Friends only (403). One per friend per local day (the
// sender's reminder timezone, else UTC): the document id is
// {from}_{to}_{day}, created once, so a second poke that day is 429 even
// under a race. No push: a poke waits on the friend's map until they open it.
import { Hono } from 'hono'
import { PokeReq, friendshipId, scoring } from '@8bit/shared'
import type { PokeDoc, PokeRes } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'
import { alreadyExists } from './common.ts'

/** The sender's own day: their reminder timezone if it is a real zone, else UTC. */
function senderTz(tz: unknown): string {
  if (typeof tz !== 'string') return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

export const pokeRoutes = new Hono<Env>().post('/pokes', async (c) => {
  const req = await body(c, PokeReq)
  const uid = c.get('uid')
  const { db, now } = c.var.deps
  if (req.to === uid) throw new HttpError('bad_request', 'you cannot poke yourself')

  const [friendship, blockedByMe, blockedMe, mySettings, event] = await Promise.all([
    db.doc(`friendships/${friendshipId(uid, req.to)}`).get(),
    db.doc(`users/${uid}/blocks/${req.to}`).get(),
    db.doc(`users/${req.to}/blocks/${uid}`).get(),
    db.doc(`users/${uid}/private/settings`).get(),
    req.eventId ? db.doc(`events/${req.eventId}`).get() : null,
  ])
  if (!friendship.exists || blockedByMe.exists || blockedMe.exists) {
    throw new HttpError('forbidden', 'you can poke friends only')
  }
  if (event && !event.exists) throw new HttpError('not_found', 'no such event')

  const at = now()
  const day = scoring.localDay(at, senderTz(mySettings.get('reminders.tz')))
  const id = `${uid}_${req.to}_${day}`
  const doc: PokeDoc = { from: uid, to: req.to, ...(req.eventId ? { eventId: req.eventId } : {}), createdAt: at.toISOString() }
  try {
    await db.doc(`pokes/${id}`).create(doc)
  } catch (err) {
    if (alreadyExists(err)) throw new HttpError('rate_limited', 'one poke per friend a day: try again tomorrow')
    throw err
  }

  return c.json({ id } satisfies PokeRes)
})
