// Turns analytics on for the site: sinks, the always-on state (the screen), and the page-wide listeners
// for clicks, visibility and errors. Screens that have their own inputs (a game, a drill player) track them where they happen.
import { useEffect } from 'react'
import { dataKind } from '../data/select.ts'
import { startActivity } from './activity.ts'
import { addSink, describe, find, flush, localSink, note, provideState, replay, seed, session, snapshot, track } from './analytics'
import { funnelOutbox, startFunnel } from './funnel.ts'

const log = localSink()

/** Inputs the game exposes, so a replay can press the same buttons the player pressed. */
type Input = (kind: string, arg?: unknown) => void
let gameInput: Input | null = null
export function setGameInput(fn: Input | null) {
  gameInput = fn
}

const modals = new Set<string>()
/** Records which pop-ups are open while `open` is true. */
export function useModalState(name: string, open: boolean) {
  useEffect(() => {
    if (!open) return
    modals.add(name)
    return () => {
      modals.delete(name)
    }
  }, [name, open])
}

export function startAnalytics() {
  addSink(log)
  // WS-ANALYTICS: journey funnel events and feedback go to the collector (VITE_ANALYTICS_URL, default
  // /api/analytics) in Firestore builds. Everything else stays in the local log.
  addSink(startFunnel({ firestore: dataKind() === 'firestore', pathname: location.pathname, replay: !!replay }))
  // How the app is used (app opens, screens, sessions, ratings): batched to /api/analytics/activity (activity.ts).
  startActivity({ firestore: dataKind() === 'firestore', replay: !!replay })

  provideState('screen', () => ({
    w: window.innerWidth,
    h: window.innerHeight,
    visible: document.visibilityState === 'visible',
    modals: [...modals],
  }))

  // Clicks on the page's own buttons and links. Game buttons are tracked by the game, so skip them here.
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target as Element | null
      if (!el || el.closest('.gba-controls, .gb-menu, .gb-title, .gb-box, .gb-finish')) return
      const desc = describe(el) || (el.classList.contains('menu-scrim') ? 'scrim' : '')
      if (desc) track('click', { target: desc })
    },
    true,
  )
  // Feedback text stays private: only that a form was sent, and how long it was.
  document.addEventListener(
    'submit',
    (e) => {
      const f = e.target as HTMLFormElement
      const len = (f.querySelector('textarea')?.value ?? '').trim().length
      note('form.submit', { form: f.getAttribute('aria-label') ?? '', length: len })
    },
    true,
  )
  document.addEventListener('visibilitychange', () => {
    note(document.hidden ? 'page.hidden' : 'page.visible')
    if (document.hidden) flush()
  })
  window.addEventListener('pagehide', () => flush())
  window.addEventListener('error', (e) => note('error', { message: e.message, at: `${e.filename}:${e.lineno}` }))
  window.addEventListener('unhandledrejection', (e) => note('error', { message: String(e.reason) }))

  note('session.start', {
    seed,
    ua: navigator.userAgent,
    lang: navigator.language,
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    replay: !!replay,
  })

  // A handle for debugging and for the replay tool.
  Object.assign(window, {
    __eightbitwcs: {
      session,
      seed,
      snapshot,
      find,
      /** This browser's saved events, oldest first. */
      log: () => log.read(),
      /** Funnel and feedback events still waiting for the collector (WS-ANALYTICS). */
      outbox: () => funnelOutbox(),
      /** Download this browser's events as a JSON file (run it from the browser console). */
      download() {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(log.read(), null, 1)], { type: 'application/json' }))
        a.download = `wcstrainer-events-${session}.json`
        a.click()
      },
      clearLog: () => log.clear(),
      /** Press a game button: kind is press, release, A, B or pick. */
      input: (kind: string, arg?: unknown) => gameInput?.(kind, arg),
    },
  })
}
