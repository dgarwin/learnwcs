import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useDataClient } from '../data/context.ts'
import { useAccount, useMe } from '../data/hooks.ts'

const PLACES = [
  { to: '/train', label: 'Train' },
  { to: '/discover', label: 'Discover' },
  { to: '/friends', label: 'Friends' },
  { to: '/settings', label: 'Settings' },
] as const

/** The WCS Trainer W, drawn in code like the app icons (scripts/icons). */
export function BrandMark({ size = 28 }: { size?: number }) {
  return <img className="brand-mark" src="/icons/favicon-64.png" alt="" width={size} height={size} />
}

/**
 * The W at the top left of every page, once you have a dancer: a menu of the
 * main places, and Log out for a saved account. (A guest's dancer is only on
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
  const wrap = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpenOn(null) }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenOn(null)
      wrap.current?.querySelector<HTMLButtonElement>('.app-menu-btn')?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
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
    <div className="app-menu" ref={wrap}>
      <button
        type="button"
        className="app-menu-btn"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls={id}
        data-testid="app-menu"
        onClick={() => setOpen(!open)}
      >
        <BrandMark />
      </button>
      {open && (
        <nav id={id} className="app-menu-list" aria-label="Menu" data-testid="app-menu-list">
          {PLACES.map((p) => (
            <NavLink key={p.to} to={p.to} className="app-menu-item" onClick={() => setOpen(false)}>{p.label}</NavLink>
          ))}
          {saved && (
            <button type="button" className="app-menu-item app-menu-out" onClick={() => void logOut()} data-testid="app-menu-log-out">Log out</button>
          )}
          {failed && <p className="app-menu-err" role="alert">Couldn’t log out. Try again.</p>}
        </nav>
      )}
    </div>
  )
}
