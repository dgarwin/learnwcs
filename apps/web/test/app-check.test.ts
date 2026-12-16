import { describe, expect, it } from 'vitest'
import type { AppCheck } from 'firebase/app-check'
import { APP_CHECK_HEADER, appCheckHeaders } from '../src/data/appCheck'

const check = {} as AppCheck

describe('appCheckHeaders', () => {
  it('sends nothing when App Check is off', async () => {
    expect(await appCheckHeaders(undefined)).toEqual({})
  })
  it('sends the token when there is one', async () => {
    const get = (() => Promise.resolve({ token: 'tok' })) as unknown as Parameters<typeof appCheckHeaders>[1]
    expect(await appCheckHeaders(check, get)).toEqual({ [APP_CHECK_HEADER]: 'tok' })
  })
  it('lets the call go without a token when the browser cannot get one', async () => {
    const get = (() => Promise.reject(new Error('appCheck/fetch-status-error'))) as unknown as Parameters<typeof appCheckHeaders>[1]
    expect(await appCheckHeaders(check, get)).toEqual({})
  })
})
