import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useDataClient } from '../data/context.ts'
import { useAccount, useMe } from '../data/hooks.ts'
import { MENU_PLACES } from '../app/tabs.ts'
import { Icon } from '../pixel/icons.tsx'


// Only loaded when asked for: the menu is on every page's first paint.
const FeedbackSheet = lazy(() => import('../features/feedback/FeedbackPrompt.tsx').then((m) => ({ default: m.FeedbackSheet })))

/** The Train WCS W, drawn in code like the app icons (scripts/icons). */
export function BrandMark({ size = 28 }: { size?: number }) {
  return <img className="brand-mark" src="/icons/favicon-64.png" alt="" width={size} height={size} />
}

/**
 * The W at the top left of every page, once you have a dancer. It opens a
 * full-screen panel from the left: the main places, and Log out for a saved
 * account. (A guest's dancer is only on
 * this phone, so it has no Log out; Settings offers saving it.)
 */
export function AppMenu() {
  const me = useMe()
  const client = useDataClient()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Open on this page only: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  // Only once the menu is open: on a page's first paint it would load the sign-in code.
  const account = useAccount({ enabled: open && !!me.data })
  const setOpen = (on: boolean) => setOpenOn(on ? pathname : null)
  const [failed, setFailed] = useState(false)
  const [feedback, setFeedback] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    // A full-screen panel: the page behind doesn't scroll, focus starts inside.
    const body = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.querySelector<HTMLElement>('.app-menu-close')?.focus()
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenOn(null)
        btn.current?.focus()
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      // Keep Tab inside the panel.
      const f = [...panel.current.querySelectorAll<HTMLElement>('a, button')]
      if (!f.length) return
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', keys)
    return () => {
      document.body.style.overflow = body
      document.removeEventListener('keydown', keys)
    }
  }, [open, pathname])

  if (!me.data) return null
  const saved = !!account.data && account.data.via !== 'guest'

  async function logOut() {
    setFailed(false)
    try {
      await client.signOut()
      qc.clear()
      await navigate('/', { replace: true })
    } catch {
      setFailed(true)
    }
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="app-menu-btn"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid="app-menu"
        onClick={() => setOpen(true)}
      >
        <BrandMark />
      </button>
      {open && createPortal(
        <div ref={panel} id={id} className="app-menu-panel" role="dialog" aria-modal="true" aria-label="Menu" data-testid="app-menu-list">
          <div className="app-menu-top">
            <span className="row" style={{ gap: 10, alignItems: 'center' }}>
              <BrandMark size={32} />
              <span className="app-menu-name">TRAIN WCS</span>
            </span>
            <button type="button" className="app-menu-close" aria-label="Close menu" onClick={() => { setOpen(false); btn.current?.focus() }}>
              <span aria-hidden="true">✕</span>
            </button>
          </div>
          <nav aria-label="Main menu" className="app-menu-nav">
            {MENU_PLACES.map((t) => (
              <NavLink key={t.to} to={t.to} className={t.id === 'train' ? 'app-menu-item app-menu-practice' : 'app-menu-item'} onClick={() => setOpen(false)}>
                <Icon name={t.icon} size={24} />
                {t.label}
              </NavLink>
            ))}
            <button type="button" className="app-menu-item" onClick={() => { setOpen(false); setFeedback(true) }} data-testid="app-menu-feedback">
              <Icon name="chat" size={24} />
              Give feedback
            </button>
          </nav>
          <div className="grow" />
          {saved && (
            <button type="button" className="app-menu-item app-menu-out" onClick={() => void logOut()} data-testid="app-menu-log-out">Log out</button>
          )}
          {failed && <p className="app-menu-err" role="alert">Couldn’t log out. Try again.</p>}
        </div>,
        document.body,
      )}
      {feedback && (
        <Suspense fallback={null}>
          <FeedbackSheet onClose={() => setFeedback(false)} />
        </Suspense>
      )}
    </>
  )
}
