// Smart training against the emulators: what you wrote becomes filters by the
// model (a stand-in here) or, without one or when it fails, the word match;
// what was asked, filled in and started is kept; skips are counted and added
// to their pick.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SmartPickDoc, SmartPickRes, SmartSkipsRes } from '@8bit/shared'
import type { SmartModel } from '../src/smart/model.ts'
import { call, dancer, expectError, harness, hasEmulator, type Harness } from './emu.ts'

const TAGS = ['anchor', 'whip', 'footwork', 'timing']
const ask = (text: string) => ({ mode: 'ask', source: 'library', ask: text, tags: TAGS })
const start = (over: object = {}) => ({ mode: 'start', source: 'library', filters: { tags: ['whip'], feel: ['hard'] }, shown: 4, given: [{ id: 'it_whip', title: 'Whip entry', from: 'library' }], ...over })

describe.skipIf(!hasEmulator)('Smart training api (emulator)', () => {
  let words: Harness
  let model: Harness
  let broken: Harness
  const seen: { ask: string; tags: readonly string[] }[] = []
  const fake: SmartModel = {
    name: 'stand-in',
    promptVersion: 'test',
    async fill(text, _source, tags) {
      seen.push({ ask: text, tags })
      // A tag it wasn't given, a repeat and odd case: only real tags come back, once each.
      return { tags: ['Whip', 'whip', 'nope', '#timing'], feel: ['hard', 'hard'], why: 'Whips that felt hard. ' }
    },
  }
  beforeAll(() => {
    words = harness()
    model = harness({ smartModel: fake })
    broken = harness({ smartModel: { ...fake, fill: async () => { throw new Error('overloaded') } } })
  })
  afterAll(async () => {
    await Promise.all([words?.close(), model?.close(), broken?.close()])
  })

  it('needs you signed in', async () => {
    await expectError(await call(words, 'POST', '/smart/pick', { body: ask('anchor') }), 401, 'unauthenticated')
    await expectError(await call(words, 'GET', '/smart/skips'), 401, 'unauthenticated')
  })

  it('asks the model, keeps only tags it was given, and records what was asked and filled in', async () => {
    const me = await dancer(model)
    const res = await call(model, 'POST', '/smart/pick', { token: me.idToken, body: ask('  smoother whips, the hard ones ') })
    expect(res.status).toBe(200)
    const body = (await res.json()) as SmartPickRes
    expect(body).toMatchObject({ filters: { tags: ['whip', 'timing'], feel: ['hard'] }, how: 'model', why: 'Whips that felt hard.' })
    expect(seen.at(-1)).toEqual({ ask: 'smoother whips, the hard ones', tags: TAGS })
    const doc = (await model.db.doc(`smartPicks/${body.pickId}`).get()).data() as SmartPickDoc
    expect(doc).toMatchObject({ uid: me.uid, source: 'library', ask: 'smoother whips, the hard ones', filled: { tags: ['whip', 'timing'], feel: ['hard'] }, how: 'model', model: 'stand-in', promptVersion: 'test' })
    expect(typeof doc.ms).toBe('number')
  })

  it('without a model, or when it fails, matches words', async () => {
    for (const h of [words, broken]) {
      const me = await dancer(h)
      const body = (await (await call(h, 'POST', '/smart/pick', { token: me.idToken, body: ask('my anchors, new ones') })).json()) as SmartPickRes
      expect(body).toMatchObject({ filters: { tags: ['anchor'], feel: ['new'] }, how: 'words' })
      expect(body.why).toBeUndefined()
      const doc = (await h.db.doc(`smartPicks/${body.pickId}`).get()).data() as SmartPickDoc
      expect(doc.how).toBe('words')
      expect(doc.model).toBeUndefined()
    }
  })

  it('OK adds the filters and drills started to your own ask; otherwise a record of its own', async () => {
    const me = await dancer(words)
    const other = await dancer(words)
    const { pickId } = (await (await call(words, 'POST', '/smart/pick', { token: me.idToken, body: ask('whips') })).json()) as SmartPickRes
    const res = (await (await call(words, 'POST', '/smart/pick', { token: me.idToken, body: start({ pickId }) })).json()) as SmartPickRes
    expect(res.pickId).toBe(pickId)
    expect((await words.db.doc(`smartPicks/${pickId}`).get()).data()).toMatchObject({ ask: 'whips', filters: { tags: ['whip'], feel: ['hard'] }, shown: 4, given: [{ id: 'it_whip' }] })
    // Someone else's pick: not touched; a new record instead.
    const theirs = (await (await call(words, 'POST', '/smart/pick', { token: other.idToken, body: start({ pickId }) })).json()) as SmartPickRes
    expect(theirs.pickId).not.toBe(pickId)
    expect((await words.db.doc(`smartPicks/${theirs.pickId}`).get()).data()).toMatchObject({ uid: other.uid, given: [{ id: 'it_whip' }] })
    // No ask (filters set by hand): a record of its own.
    const solo = (await (await call(words, 'POST', '/smart/pick', { token: me.idToken, body: start() })).json()) as SmartPickRes
    expect((await words.db.doc(`smartPicks/${solo.pickId}`).get()).data()).toMatchObject({ uid: me.uid, source: 'library', filters: { tags: ['whip'], feel: ['hard'] } })
  })

  it('refuses an empty or too long ask, or a start with no drills', async () => {
    const me = await dancer(words)
    await expectError(await call(words, 'POST', '/smart/pick', { token: me.idToken, body: ask('   ') }), 400, 'bad_request')
    await expectError(await call(words, 'POST', '/smart/pick', { token: me.idToken, body: ask('x'.repeat(141)) }), 400, 'bad_request')
    await expectError(await call(words, 'POST', '/smart/pick', { token: me.idToken, body: start({ given: [] }) }), 400, 'bad_request')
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
