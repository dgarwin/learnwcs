// enablePush with every browser and Firebase piece mocked: permission is only
// asked when called, a missing config disables push cleanly, and the token is
// registered through the data layer.
import { describe, expect, it, vi } from 'vitest'
import { firebaseConfig, pushConfig } from '../src/pwa/config.ts'
import { enablePush, pushAvailability, pushErrorMessage, type PushDeps, type PushError } from '../src/pwa/push.ts'

const ENV = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_PROJECT_ID: 'proj',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
  VITE_FIREBASE_APP_ID: '1:123:web:abc',
  VITE_FIREBASE_VAPID_KEY: 'vapid',
}

function deps(over: Partial<PushDeps> = {}) {
  const reg = { scope: '/' } as ServiceWorkerRegistration
  const d = {
    config: pushConfig(ENV),
    permission: vi.fn((): NotificationPermission => 'default'),
    requestPermission: vi.fn(async (): Promise<NotificationPermission> => 'granted'),
    supported: vi.fn(() => true),
    needsInstall: vi.fn(() => false),
    registration: vi.fn(async () => reg),
    fetchToken: vi.fn(async () => 'tok_123'),
    ...over,
  }
  return { d, reg }
}

describe('config', () => {
  it('reads VITE_FIREBASE_* and fills in the auth domain', () => {
    expect(firebaseConfig(ENV)).toEqual({
      apiKey: 'key',
      projectId: 'proj',
      messagingSenderId: '123',
      appId: '1:123:web:abc',
      authDomain: 'proj.firebaseapp.com',
      storageBucket: undefined,
    })
    expect(pushConfig(ENV)?.vapidKey).toBe('vapid')
  })

  it('is null when anything required is missing or blank', () => {
    expect(firebaseConfig({})).toBeNull()
    expect(firebaseConfig({ ...ENV, VITE_FIREBASE_APP_ID: '  ' })).toBeNull()
    expect(pushConfig({ ...ENV, VITE_FIREBASE_VAPID_KEY: undefined })).toBeNull()
  })

  it('is off in the test build, which has no Firebase env', () => {
    expect(pushConfig()).toBeNull()
  })
})

describe('enablePush', () => {
  it('asks permission, gets a token with the VAPID key and the app SW, and registers it', async () => {
    const { d, reg } = deps()
    const register = vi.fn(async () => {})
    await expect(enablePush(register, d)).resolves.toEqual({ token: 'tok_123' })
    expect(d.requestPermission).toHaveBeenCalledTimes(1)
    expect(d.fetchToken).toHaveBeenCalledWith(expect.objectContaining({ vapidKey: 'vapid' }), reg)
    expect(register).toHaveBeenCalledWith('tok_123')
  })

  it("doesn't ask again when permission was already granted", async () => {
    const { d } = deps({ permission: vi.fn((): NotificationPermission => 'granted') })
    await expect(enablePush(async () => {}, d)).resolves.toEqual({ token: 'tok_123' })
    expect(d.requestPermission).not.toHaveBeenCalled()
  })

  it('is disabled cleanly without config: no prompt, no Firebase, no throw', async () => {
    const { d } = deps({ config: null })
    const register = vi.fn()
    await expect(enablePush(register, d)).resolves.toEqual({ error: 'not-configured' })
    expect(d.requestPermission).not.toHaveBeenCalled()
    expect(d.fetchToken).not.toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()
  })

  it('also works with the real defaults when unconfigured (the test build)', async () => {
    const request = vi.fn()
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: request })
    try {
      await expect(enablePush(vi.fn())).resolves.toEqual({ error: 'not-configured' })
      expect(request).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('reports a refusal and registers nothing', async () => {
    const { d } = deps({ requestPermission: vi.fn(async (): Promise<NotificationPermission> => 'denied') })
    const register = vi.fn()
    await expect(enablePush(register, d)).resolves.toEqual({ error: 'denied' })
    expect(d.fetchToken).not.toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()
  })

  it("doesn't prompt when notifications were blocked earlier", async () => {
    const { d } = deps({ permission: vi.fn((): NotificationPermission => 'denied') })
    await expect(enablePush(vi.fn(), d)).resolves.toEqual({ error: 'denied' })
    expect(d.requestPermission).not.toHaveBeenCalled()
  })

  it('on iOS outside the Home Screen app, explains instead of prompting', async () => {
    const { d } = deps({ needsInstall: vi.fn(() => true) })
    await expect(enablePush(vi.fn(), d)).resolves.toEqual({ error: 'needs-install' })
    expect(d.requestPermission).not.toHaveBeenCalled()
  })

  it('reports unsupported browsers and FCM saying no', async () => {
    const a = deps({ supported: vi.fn(() => false) })
    await expect(enablePush(vi.fn(), a.d)).resolves.toEqual({ error: 'unsupported' })
    expect(a.d.requestPermission).not.toHaveBeenCalled()
    const b = deps({ fetchToken: vi.fn(async () => null) })
    await expect(enablePush(vi.fn(), b.d)).resolves.toEqual({ error: 'unsupported' })
  })

  it('turns token and register failures into an error, never a throw', async () => {
    const a = deps({ fetchToken: vi.fn(async () => Promise.reject(new Error('messaging/token-subscribe-failed'))) })
    await expect(enablePush(vi.fn(), a.d)).resolves.toEqual({ error: 'failed', detail: 'messaging/token-subscribe-failed' })
    const b = deps()
    await expect(enablePush(vi.fn(async () => Promise.reject(new Error('501'))), b.d)).resolves.toEqual({
      error: 'failed',
      detail: '501',
    })
    const c = deps({ registration: vi.fn(async () => Promise.reject(new Error('no service worker'))) })
    await expect(enablePush(vi.fn(), c.d)).resolves.toMatchObject({ error: 'failed' })
  })

  it('pushAvailability never asks for anything', () => {
    const { d } = deps()
    expect(pushAvailability(d)).toBe('ok')
    expect(d.requestPermission).not.toHaveBeenCalled()
  })

  it('has a message for every error', () => {
    const errors: PushError[] = ['not-configured', 'unsupported', 'needs-install', 'denied', 'failed']
    for (const e of errors) expect(pushErrorMessage(e).length).toBeGreaterThan(10)
  })
})
