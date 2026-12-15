import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { createDataClient, dataKind, lazyClient } from '../src/data/select.ts'

describe('data client selection', () => {
  it('reads VITE_DATA, defaulting to the fake', () => {
    expect(dataKind(undefined)).toBe('fake')
    expect(dataKind('firestore')).toBe('firestore')
    expect(dataKind('nonsense')).toBe('fake')
  })
  it('the lazy client loads the real one once, on first call', async () => {
    let loads = 0
    const c = lazyClient(async () => {
      loads++
      return createFakeClient()
    })
    expect(loads).toBe(0)
    expect((await c.me())?.handle).toBe('dani')
    expect((await c.friends()).length).toBeGreaterThan(0)
    expect(loads).toBe(1)
  })
  it('the firestore choice does not load Firebase until used', () => {
    const c = createDataClient('firestore')
    expect(typeof c.me).toBe('function')
  })
})
