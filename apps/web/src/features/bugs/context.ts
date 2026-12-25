// What a bug report carries besides the person's words: the app build, the
// last few screens (paths with ids and handles taken out: /u/:handle),
// errors hit this visit, the browser and the screen
// size. The form shows all of it before anything is sent.
import type { BugContext } from '@8bit/shared'

// The routes whose second part names someone or something.
const NAMED = new Set(['s', 'u', 'e', 'c', 'circuits', 'shared'])
/** "/u/maya" → "/u/:id"; "/e/code/AB12" → "/e/code/:id". */
export function screenOf(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean).slice(0, 4)
  if (parts[0] === 'e' && parts[1] === 'code') parts.splice(2, parts.length, ':id')
  else if (NAMED.has(parts[0]) && parts.length > 1) parts[1] = ':id'
  return ('/' + parts.join('/')).slice(0, 120)
}

const SCREENS_MAX = 10
const ERRORS_MAX = 5
const screens: string[] = []
const errors: string[] = []

/** Called on every navigation (main.tsx). */
export function recordScreen(pathname: string): void {
  const name = screenOf(pathname)
  if (screens[screens.length - 1] === name) return
  screens.push(name)
  if (screens.length > SCREENS_MAX) screens.shift()
}

export function recordError(e: unknown): void {
  const text = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300)
  if (!text || errors[errors.length - 1] === text) return
  errors.push(text)
  if (errors.length > ERRORS_MAX) errors.shift()
}

let listening = false
/** Keeps the page's uncaught errors and rejections for a report. */
export function startBugContext(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('error', (e) => recordError(e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => recordError(e.reason))
}

export function bugContext(): BugContext {
  const w = typeof window === 'undefined' ? undefined : window
  return {
    version: (import.meta.env.VITE_BUILD_ID || 'dev').slice(0, 60),
    // The report's own screen is last; it says nothing.
    screens: screens.filter((s, i) => !(i === screens.length - 1 && s === screenOf('/settings/bug'))),
    errors: [...errors],
    device: (typeof navigator === 'undefined' ? '' : navigator.userAgent).slice(0, 300),
    viewport: w ? `${Math.round(w.innerWidth)}x${Math.round(w.innerHeight)}` : '0x0',
  }
}

/** For tests. */
export function resetBugContext(): void {
  screens.length = 0
  errors.length = 0
}
