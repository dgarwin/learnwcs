// The daily Discover job also keeps public drills' and collections' owner
// names right: added where missing, changed after a rename, never on private ones.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fillOwnerNames } from '../src/discover/job.ts'
import { hasEmulator, harness, rand, userDoc, type Harness } from './emu.ts'

describe.skipIf(!hasEmulator)('owner names on public drills (emulator)', () => {
  let h: Harness
  beforeAll(() => {
    h = harness()
  })
  afterAll(async () => {
    await h?.close()
  })

  it('names public drills and collections, fixes renamed ones, leaves private ones alone', async () => {
    const uid = `u_${rand(8)}`
    await h.db.doc(`users/${uid}`).set(userDoc('Dana'))
    const owner = { kind: 'user', id: uid }
    const base = { owner, type: 'drill', title: 'X', tags: [], inStudio: false, createdAt: '2026-12-01T00:00:00.000Z' }
    await h.db.doc(`items/${uid}_pub`).set({ ...base, visibility: 'public' })
    await h.db.doc(`items/${uid}_old`).set({ ...base, visibility: 'public', ownerName: 'Old name' })
    await h.db.doc(`items/${uid}_priv`).set({ ...base, visibility: 'private' })
    await h.db.doc(`circuits/${uid}_c`).set({ owner, name: 'C', steps: [], published: true, totalSec: 60, visibility: 'public', createdAt: base.createdAt })

    await fillOwnerNames(h.db)
    const get = async (p: string) => (await h.db.doc(p).get()).get('ownerName')
    expect(await get(`items/${uid}_pub`)).toBe('Dana')
    expect(await get(`items/${uid}_old`)).toBe('Dana')
    expect(await get(`items/${uid}_priv`)).toBeUndefined()
    expect(await get(`circuits/${uid}_c`)).toBe('Dana')
  })
})
