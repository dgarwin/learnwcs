// One Back for the whole app: it returns to the page you came from. Only when
// there is no such page (you opened a shared link, or a fresh tab) does it go
// to the screen's own fallback, in place, so Back never leaves the app.
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** True when this page was reached by navigating inside the app. */
export function useCameFromApp(): boolean {
  const key = useLocation().key
  // The browser router numbers its history entries (idx 0 is the first page of
  // the visit, and a replace keeps the number). The memory router (tests) has
  // none, so there a fresh key means we navigated here.
  const idx = (typeof window !== 'undefined' ? (window.history.state as { idx?: number } | null)?.idx : undefined)
  return typeof idx === 'number' ? idx > 0 : key !== 'default'
}

/** Goes back a page, or to `fallback` when this is the first page of the visit. */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate()
  const inApp = useCameFromApp()
  return useCallback(() => {
    if (inApp) void navigate(-1)
    else void navigate(fallback, { replace: true })
  }, [inApp, navigate, fallback])
}
