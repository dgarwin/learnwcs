// The "Add to home screen" card: when it shows, the iOS path, dismissal, and
// capturing beforeinstallprompt.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  INSTALL_DISMISSED_KEY, countVisit, createInstallPromptStore, installMode, isDismissed, isOnboardingPath,
  rememberDismissed, type InstallState,
} from '../src/pwa/install.ts'
import { isIos, isIosSafari, isStandalone } from '../src/pwa/platform.ts'

const base: InstallState = {
  pathname: '/train',
  dismissed: false,
  standalone: false,
  visits: 2,
  hasPrompt: true,
  iosSafari: false,
}

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  ipadSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
}

describe('installMode', () => {
  it('shows the prompt card on Home once Chrome offered an install', () => {
    expect(installMode(base)).toBe('prompt')
    expect(installMode({ ...base, pathname: '/train' })).toBe('prompt')
    expect(installMode({ ...base, pathname: '/ranks' })).toBe('prompt')
  })

  it('never shows during onboarding or on the landing page', () => {
    for (const pathname of ['/start', '/start/catchphrase', '/start/save', '/u/maya']) {
      expect(isOnboardingPath(pathname)).toBe(true)
      expect(installMode({ ...base, pathname })).toBeNull()
      expect(installMode({ ...base, pathname, hasPrompt: false, iosSafari: true })).toBeNull()
    }
    expect(isOnboardingPath('/startle')).toBe(false)
    expect(isOnboardingPath('/')).toBe(false)
  })

  it('stays off focused screens like the drill player, scanner and map', () => {
    for (const pathname of ['/train/play', '/scan', '/friends', '/settings/reminders', '/share/card']) {
      expect(installMode({ ...base, pathname })).toBeNull()
    }
  })

  it('is gentle: not on the first visit', () => {
    expect(installMode({ ...base, visits: 1 })).toBeNull()
    expect(installMode({ ...base, visits: 5 })).toBe('prompt')
  })

  it('stays away once dismissed, or when already installed', () => {
    expect(installMode({ ...base, dismissed: true })).toBeNull()
    expect(installMode({ ...base, standalone: true })).toBeNull()
    expect(installMode({ ...base, hasPrompt: false, iosSafari: true, standalone: true })).toBeNull()
  })

  it('shows Share → Add to Home Screen instructions on iOS Safari', () => {
    expect(installMode({ ...base, hasPrompt: false, iosSafari: true })).toBe('ios')
  })

  it('shows nothing when the browser offers no way to install', () => {
    expect(installMode({ ...base, hasPrompt: false })).toBeNull()
  })
})

describe('platform', () => {
  it('detects iOS Safari only', () => {
    expect(isIosSafari(UA.iphoneSafari)).toBe(true)
    expect(isIosSafari(UA.ipadSafari, 5)).toBe(true) // iPadOS pretends to be a Mac
    expect(isIosSafari(UA.macSafari, 0)).toBe(false)
    expect(isIosSafari(UA.iphoneChrome)).toBe(false) // Chrome on iOS can't add to Home Screen the same way
    expect(isIosSafari(UA.androidChrome)).toBe(false)
    expect(isIos(UA.iphoneChrome)).toBe(true)
  })

  it('detects standalone from display-mode or navigator.standalone', () => {
    const win = (standalone: boolean | undefined, media: boolean) =>
      ({ navigator: { standalone }, matchMedia: () => ({ matches: media }) }) as unknown as Window
    expect(isStandalone(win(undefined, false))).toBe(false)
    expect(isStandalone(win(undefined, true))).toBe(true)
    expect(isStandalone(win(true, false))).toBe(true)
  })
})

describe('storage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('remembers a dismissal in localStorage', () => {
    expect(isDismissed()).toBe(false)
    rememberDismissed()
    expect(localStorage.getItem(INSTALL_DISMISSED_KEY)).toBe('1')
    expect(isDismissed()).toBe(true)
  })

  it('counts a visit once per tab session', () => {
    expect(countVisit()).toBe(1)
    expect(countVisit()).toBe(1) // a reload in the same tab
    sessionStorage.clear() // a new tab or a later visit
    expect(countVisit()).toBe(2)
  })

  it('never throws when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    } as unknown as Storage
    expect(isDismissed(blocked)).toBe(false)
    expect(() => rememberDismissed(blocked)).not.toThrow()
    expect(countVisit(blocked, blocked)).toBe(0)
  })
})

describe('createInstallPromptStore', () => {
  function fakePromptEvent(outcome: 'accepted' | 'dismissed') {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
    e.prompt = vi.fn(async () => {})
    e.userChoice = Promise.resolve({ outcome })
    return e
  }

  it('captures beforeinstallprompt, keeps the mini-infobar away, and prompts once', async () => {
    const target = new EventTarget() as unknown as Window
    const store = createInstallPromptStore(target)
    const changed = vi.fn()
    store.subscribe(changed)
    expect(store.get()).toBeNull()

    const e = fakePromptEvent('accepted')
    target.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    expect(store.get()).toBe(e)
    expect(changed).toHaveBeenCalledTimes(1)

    await expect(store.prompt()).resolves.toBe(true)
    expect(e.prompt).toHaveBeenCalledTimes(1)
    expect(store.get()).toBeNull() // the event can only be used once
    await expect(store.prompt()).resolves.toBe(false)
  })

  it('reports a dismissed prompt and forgets the event once installed', async () => {
    const target = new EventTarget() as unknown as Window
    const store = createInstallPromptStore(target)
    target.dispatchEvent(fakePromptEvent('dismissed'))
    await expect(store.prompt()).resolves.toBe(false)

    target.dispatchEvent(fakePromptEvent('accepted'))
    expect(store.get()).not.toBeNull()
    target.dispatchEvent(new Event('appinstalled'))
    expect(store.get()).toBeNull()
  })
})
