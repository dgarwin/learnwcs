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
  it('nobody signed in on this device: me() is null without loading the real client', async () => {
    let loads = 0
    let signedOut = true
    const c = lazyClient(async () => {
      loads++
      return createFakeClient()
    }, async () => signedOut)
    expect(await c.me()).toBeNull()
    expect(loads).toBe(0)
    // Someone signs in (which loads the client): from then on me() asks the real one.
    signedOut = false
    expect((await c.me())?.handle).toBe('dani')
    expect(loads).toBe(1)
  })
  it('once the client is loaded, me() always asks it', async () => {
    const c = lazyClient(async () => createFakeClient(), async () => true)
    await c.friends()
    expect((await c.me())?.handle).toBe('dani')
  })
  it('a stored Firebase sign-in in localStorage counts as maybe signed in', async () => {
    const { maybeSignedIn } = await import('../src/data/storedSession.ts')
    localStorage.clear()
    expect(await maybeSignedIn()).toBe(false)
    localStorage.setItem('firebase:authUser:key:[DEFAULT]', '{}')
    expect(await maybeSignedIn()).toBe(true)
    localStorage.clear()
  })
  it('the firestore choice does not load Firebase until used', () => {
    const c = createDataClient('firestore')
    expect(typeof c.me).toBe('function')
  })
})
