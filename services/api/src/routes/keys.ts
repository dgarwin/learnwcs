// Personal keys for AI assistants: GET /me/keys lists yours, POST /me/keys
// makes one (shown this once), DELETE /me/keys/:id revokes one. Only a hash of
// each key is stored (apiKeys/{sha-256}), so a leak of the database leaks no keys.
import { createHash, randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { MakeApiKeyReq } from '@8bit/shared'
import type { ApiKeyDoc, ApiKeyInfo } from '@8bit/shared'
import { HttpError } from '../errors.ts'
import { body, type Env } from '../http.ts'

/** Most keys one dancer may have at once. */
export const MAX_KEYS = 10
/** Every key starts with this, so it's easy to spot (and to scan for in leaks). */
export const KEY_PREFIX = 'wcs_'

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex')
export const newKey = () => KEY_PREFIX + randomBytes(24).toString('base64url')

const info = (id: string, d: ApiKeyDoc): ApiKeyInfo => ({ id, name: d.name, hint: d.hint, createdAt: d.createdAt, ...(d.usedAt ? { usedAt: d.usedAt } : {}) })

export const keyRoutes = new Hono<Env>()
  .get('/me/keys', async (c) => {
    const { db } = c.var.deps
    const snap = await db.collection('apiKeys').where('uid', '==', c.get('uid')).get()
    const keys = snap.docs.map((d) => info(d.id, d.data() as ApiKeyDoc)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return c.json({ keys })
  })
  .post('/me/keys', async (c) => {
    const req = await body(c, MakeApiKeyReq)
    const { db, now } = c.var.deps
    const uid = c.get('uid')
    if (!(await db.doc(`users/${uid}`).get()).exists) throw new HttpError('bad_request', 'make your dancer first')
    const have = await db.collection('apiKeys').where('uid', '==', uid).count().get()
    if (have.data().count >= MAX_KEYS) throw new HttpError('conflict', `you have ${MAX_KEYS} keys already; revoke one first`)
    const key = newKey()
    const id = hashKey(key)
    const doc: ApiKeyDoc = { uid, name: req.name, hint: key.slice(-4), createdAt: now().toISOString() }
    await db.doc(`apiKeys/${id}`).create(doc)
    return c.json({ key, info: info(id, doc) })
  })
  .delete('/me/keys/:id', async (c) => {
    const { db } = c.var.deps
    const id = c.req.param('id')
    if (!/^[0-9a-f]{64}$/.test(id)) throw new HttpError('not_found', 'no such key')
    const ref = db.doc(`apiKeys/${id}`)
    const snap = await ref.get()
    if (!snap.exists || snap.get('uid') !== c.get('uid')) throw new HttpError('not_found', 'no such key')
    await ref.delete()
    return c.json({ ok: true as const })
  })
