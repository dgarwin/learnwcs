// Smart training against the emulators: picks by the model (a stand-in here)
// or, without one or when it fails, the word match; what was asked and given
// is kept; skips are counted and added to their pick.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SmartCandidate, SmartPickDoc, SmartPickRes, SmartSkipsRes } from '@8bit/shared'
import type { SmartModel } from '../src/smart/model.ts'
import { call, dancer, expectError, harness, hasEmulator, type Harness } from './emu.ts'

const c = (id: string, title: string, tags: string[], from: 'library' | 'discover' = 'library'): SmartCandidate => ({ id, title, tags, from, skips: 0 })
const pool = [c('it_anchor', 'Anchor triple', ['anchor']), c('it_whip', 'Whip entry', ['whip']), c('it_walk', 'Walk-walk', ['footwork'])]
const ask = (text: string) => ({ mode: 'ask', source: 'library', ask: text, candidates: pool })

describe.skipIf(!hasEmulator)('Smart training api (emulator)', () => {
  let words: Harness
  let model: Harness
  let broken: Harness
  const seen: { ask: string; n: number }[] = []
  const fake: SmartModel = {
    name: 'stand-in',
    promptVersion: 'test',
    async pick(text, _source, candidates) {
      seen.push({ ask: text, n: candidates.length })
      // An id it wasn't given, a repeat and too many: only real ones come back, three at most.
      return { ids: ['it_whip', 'it_whip', 'it_nope', 'it_walk', 'it_anchor', 'it_anchor'], why: 'Whips first, then the rest. ' }
    },
  }
  beforeAll(() => {
    words = harness()
    model = harness({ smartModel: fake })
    broken = harness({ smartModel: { ...fake, pick: async () => { throw new Error('overloaded') } } })
  })
  afterAll(async () => {
    await Promise.all([words?.close(), model?.close(), broken?.close()])
  })

  it('needs you signed in', async () => {
    await expectError(await call(words, 'POST', '/smart/pick', { body: ask('anchor') }), 401, 'unauthenticated')
    await expectError(await call(words, 'GET', '/smart/skips'), 401, 'unauthenticated')
  })

  it('asks the model, keeps only drills it was given, and records what was asked and given', async () => {
    const me = await dancer(model)
    const res = await call(model, 'POST', '/smart/pick', { token: me.idToken, body: ask('  smoother whips ') })
    expect(res.status).toBe(200)
    const body = (await res.json()) as SmartPickRes
    expect(body).toMatchObject({ ids: ['it_whip', 'it_walk', 'it_anchor'], how: 'model', why: 'Whips first, then the rest.' })
    expect(seen.at(-1)).toEqual({ ask: 'smoother whips', n: 3 })
    const doc = (await model.db.doc(`smartPicks/${body.pickId}`).get()).data() as SmartPickDoc
    expect(doc).toMatchObject({
      uid: me.uid, mode: 'ask', source: 'library', ask: 'smoother whips', candidates: 3, how: 'model', model: 'stand-in', promptVersion: 'test',
      given: [{ id: 'it_whip', title: 'Whip entry', from: 'library' }, { id: 'it_walk', title: 'Walk-walk', from: 'library' }, { id: 'it_anchor', title: 'Anchor triple', from: 'library' }],
    })
    expect(typeof doc.ms).toBe('number')
  })

  it('without a model, or when it fails, matches words', async () => {
    for (const h of [words, broken]) {
      const me = await dancer(h)
      const body = (await (await call(h, 'POST', '/smart/pick', { token: me.idToken, body: ask('my anchor') })).json()) as SmartPickRes
      expect(body).toMatchObject({ ids: ['it_anchor'], how: 'words' })
      expect(body.why).toBeUndefined()
      const doc = (await h.db.doc(`smartPicks/${body.pickId}`).get()).data() as SmartPickDoc
      expect(doc.how).toBe('words')
      expect(doc.model).toBeUndefined()
    }
  })

  it('Decide for me is only recorded', async () => {
    const me = await dancer(words)
    const given = [{ id: 'it_anchor', title: 'Anchor triple', from: 'library' }, { id: 'it_new', title: 'New one', from: 'discover' }]
    const body = (await (await call(words, 'POST', '/smart/pick', { token: me.idToken, body: { mode: 'decide', source: 'discover', given } })).json()) as SmartPickRes
    expect(body).toMatchObject({ ids: ['it_anchor', 'it_new'], how: 'decide' })
    expect((await words.db.doc(`smartPicks/${body.pickId}`).get()).data()).toMatchObject({ uid: me.uid, mode: 'decide', source: 'discover', given, how: 'decide' })
  })

  it('refuses an empty ask or no drills to pick from', async () => {
    const me = await dancer(words)
    await expectError(await call(words, 'POST', '/smart/pick', { token: me.idToken, body: ask('   ') }), 400, 'bad_request')
    await expectError(await call(words, 'POST', '/smart/pick', { token: me.idToken, body: { ...ask('anchor'), candidates: [] } }), 400, 'bad_request')
  })

  it('counts skips, and adds them to your own pick only', async () => {
    const me = await dancer(words)
    const other = await dancer(words)
    const { pickId } = (await (await call(words, 'POST', '/smart/pick', { token: me.idToken, body: ask('anchor') })).json()) as SmartPickRes
    for (let i = 0; i < 2; i++) expect((await call(words, 'POST', '/smart/skip', { token: me.idToken, body: { id: 'it_anchor', pickId } })).status).toBe(200)
    await call(words, 'POST', '/smart/skip', { token: other.idToken, body: { id: 'it_walk', pickId } })
    expect(((await (await call(words, 'GET', '/smart/skips', { token: me.idToken })).json()) as SmartSkipsRes).skips).toEqual({ it_anchor: 2 })
    expect(((await (await call(words, 'GET', '/smart/skips', { token: other.idToken })).json()) as SmartSkipsRes).skips).toEqual({ it_walk: 1 })
    expect((await words.db.doc(`smartPicks/${pickId}`).get()).get('skipped')).toEqual(['it_anchor'])
  })
})
