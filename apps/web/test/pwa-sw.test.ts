// The service worker's pure parts: which navigations get the app shell, and
// where a tapped notification goes.
import { describe, expect, it } from 'vitest'
import { ROUTES } from '../../../e2e/routes.ts'
import { isAppRoute } from '../src/pwa/navigation.ts'
import { messageToNotification, notificationUrl } from '../src/pwa/notify.ts'

describe('isAppRoute', () => {
  it.each(ROUTES)('$path is served from the app shell', ({ path }) => {
    expect(isAppRoute(new URL(path, 'https://trainwcs.com').pathname)).toBe(true)
  })

  it('ignores a trailing slash', () => {
    expect(isAppRoute('/ranks/')).toBe(true)
    expect(isAppRoute('/')).toBe(true)
  })

  it('leaves other paths to the network (and the offline page)', () => {
    for (const p of ['/no/such/page', '/api/healthz', '/og/u/maya', '/img/card/x.png', '/u/maya/extra', '/ranksx', '/sw.js']) {
      expect(isAppRoute(p)).toBe(false)
    }
  })
})

describe('notificationUrl', () => {
  const origin = 'https://trainwcs.com'
  it('uses the url in the data payload', () => {
    expect(notificationUrl({ url: '/s/u_maya' }, origin)).toBe('https://trainwcs.com/s/u_maya')
    expect(notificationUrl({ url: 'https://trainwcs.com/e/ev_bop?x=1' }, origin)).toBe('https://trainwcs.com/e/ev_bop?x=1')
  })
  it('reads the notifications the FCM SDK showed itself', () => {
    expect(notificationUrl({ FCM_MSG: { data: { url: '/find' } } }, origin)).toBe('https://trainwcs.com/find')
    expect(notificationUrl({ FCM_MSG: { fcmOptions: { link: '/ranks' } } }, origin)).toBe('https://trainwcs.com/ranks')
  })
  it('falls back to home, and never opens another site', () => {
    expect(notificationUrl(undefined, origin)).toBe('https://trainwcs.com/')
    expect(notificationUrl({}, origin)).toBe('https://trainwcs.com/')
    expect(notificationUrl({ url: 'https://evil.example/' }, origin)).toBe('https://trainwcs.com/')
    expect(notificationUrl({ url: 'javascript:alert(1)' }, origin)).toBe('https://trainwcs.com/')
  })
})

describe('messageToNotification', () => {
  it('shows data-only messages with the app icon and keeps the url', () => {
    expect(messageToNotification({ data: { title: 'Maya added a video', body: 'Sugar push drill', url: '/s/u_maya' } })).toEqual({
      title: 'Maya added a video',
      options: expect.objectContaining({ body: 'Sugar push drill', icon: '/icons/icon-192.png', data: { url: '/s/u_maya' } }),
    })
    expect(messageToNotification({ data: {} })?.title).toBe('WCS Trainer')
  })
  it('leaves messages with a notification block to the FCM SDK', () => {
    expect(messageToNotification({ notification: { title: 'x' }, data: {} })).toBeNull()
  })
})
