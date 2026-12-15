// WS-ANALYTICS: POST /analytics against the Auth and Firestore emulators.
// A real (anonymous) Firebase user is accepted, the default sink is the
// in-memory one, and the once-per-user ledger lives in
// users/{uid}/private/analytics, so a repeat from another phone is dropped.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getAuth } from 'firebase-admin/auth'
import { SEED } from '@8bit/shared'
import { createApp } from '../src/app.ts'
import { memorySink, type MemorySink } from '../src/routes/analyticsSink.ts'
import { hasEmulator, harness, signUp, type Harness } from './emu.ts'

async function anonymous() {
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) },
  )
  return (await res.json()) as { localId: string; idToken: string }
}

describe.skipIf(!hasEmulator)('POST /analytics (emulator)', () => {
  let h: Harness
  let app: ReturnType<typeof createApp>
  beforeAll(() => {
    h = harness()
    // The defaults, as the api picks them under the emulator: memory sink, Firestore ledger.
    app = createApp({ db: h.db, auth: getAuth(h.admin), log: () => {}, now: () => new Date(SEED.now), rateLimit: { capacity: 1000, refillPerSec: 100 } })
  })
  afterAll(async () => {
    await h?.close()
  })
  const post = (token: string, events: unknown[]) =>
    app.request('/analytics', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ events }) })
  const ev = (name: string, props?: unknown) => ({ name, at: SEED.now, entry: 'poster', ...(props ? { props } : {}) })

  it('an anonymous user’s events go to the memory sink, once each, and the ledger is in Firestore', async () => {
    const anon = await anonymous()
    const res = await post(anon.idToken, [ev('link_opened'), ev('character_made', { role: 'lead' })])
    expect(await res.json()).toEqual({ ok: true, accepted: 2, duplicates: 0 })
    // Same user, another phone: the ledger drops the repeat.
    expect(await (await post(anon.idToken, [ev('link_opened'), ev('account', { method: 'email' })])).json()).toEqual({ ok: true, accepted: 1, duplicates: 1 })
    const ledger = (await h.db.doc(`users/${anon.localId}/private/analytics`).get()).get('sent') as Record<string, string>
    expect(Object.keys(ledger).sort()).toEqual(['account', 'character_made', 'link_opened'])
  })

  it('an injected memory sink (as the e2e stack uses) gets the rows, for a signed-in user', async () => {
    const sink: MemorySink = memorySink()
    const withSink = createApp({ db: h.db, auth: getAuth(h.admin), log: () => {}, analytics: { sink } })
    const other = await signUp()
    const res = await withSink.request('/analytics', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${other.idToken}` },
      body: JSON.stringify({ events: [ev('first_share', { what: 'card', how: 'shared' })] }),
    })
    expect(res.status).toBe(200)
    expect(sink.rows).toMatchObject([{ uid: other.uid, name: 'first_share', entry: 'poster', props: '{"what":"card","how":"shared"}' }])
  })
})
