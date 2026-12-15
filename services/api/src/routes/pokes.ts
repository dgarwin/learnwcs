// POST /pokes {to, eventId?}: a gentle nudge to a friend ("Maya poked you
// from Bop Night"). Friends only (403). One per friend per local day (the
// sender's reminder timezone, else UTC): the document id is
// {from}_{to}_{day}, created once, so a second poke that day is 429 even
// under a race. The push goes out straight from here through FCM; dead
// tokens are pruned from the friend's settings.
import { Hono } from 'hono'
import { FieldValue } from 'firebase-admin/firestore'
import { PokeReq, friendshipId, scoring } from '@8bit/shared'
import type { EventDoc, PokeDoc, PokeRes, UserDoc } from '@8bit/shared'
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
  const { db, now, push, log } = c.var.deps
  if (req.to === uid) throw new HttpError('bad_request', 'you cannot poke yourself')

  const [friendship, blockedByMe, blockedMe, me, mySettings, event] = await Promise.all([
    db.doc(`friendships/${friendshipId(uid, req.to)}`).get(),
    db.doc(`users/${uid}/blocks/${req.to}`).get(),
    db.doc(`users/${req.to}/blocks/${uid}`).get(),
    db.doc(`users/${uid}`).get(),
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

  // The push is best effort: the poke is saved either way, and shows under "Since last time".
  const name = me.exists ? (me.data() as UserDoc).displayName : 'A friend'
  const where = event?.exists ? ` from ${(event.data() as EventDoc).name}` : ''
  const settingsRef = db.doc(`users/${req.to}/private/settings`)
  try {
    const target = await settingsRef.get()
    const tokens = (target.get('pushTokens') as unknown[] | undefined)?.filter((t): t is string => typeof t === 'string') ?? []
    if (tokens.length) {
      const { invalid } = await push.send(tokens, {
        title: `${name} poked you${where}`,
        body: req.eventId ? 'Come say hi on the floor when you’re ready.' : 'Say hi back whenever you like.',
        url: req.eventId ? `/e/${req.eventId}` : `/s/${uid}`,
        tag: `poke-${uid}`,
      })
      if (invalid.length) await settingsRef.update({ pushTokens: FieldValue.arrayRemove(...invalid) })
    }
  } catch (err) {
    log({ severity: 'WARNING', message: 'poke push failed', pokeId: id, error: err instanceof Error ? err.message : String(err) })
  }
  return c.json({ id } satisfies PokeRes)
})
