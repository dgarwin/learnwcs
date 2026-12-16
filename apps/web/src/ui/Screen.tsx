import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './icons.tsx'

interface ScreenProps {
  /** data-testid becomes `screen-<name>`. */
  name: string
  title: ReactNode
  /** Hide the h1 visually (screens whose mockup has no visible title, e.g. the map). */
  hideTitle?: boolean
  /** Shows the 44×44 back arrow: a link to this path, or a button that runs this. */
  back?: string | (() => void)
  /** Shown at the right of the title row. */
  action?: ReactNode
  children?: ReactNode
}

/** The frame every route renders: a test id, one h1, an optional back link. */
export function Screen({ name, title, hideTitle, back, action, children }: ScreenProps) {
  return (
    <main className="screen" data-testid={`screen-${name}`}>
      {(back || action || !hideTitle) && (
        <div className="screen-head">
          {typeof back === 'string' && (
            <Link to={back} className="back" aria-label="Back">
              <Icon name="back" size={20} />
            </Link>
          )}
          {typeof back === 'function' && (
            <button type="button" className="back" aria-label="Back" onClick={back}>
              <Icon name="back" size={20} />
            </button>
          )}
          <h1 className={hideTitle ? 'sr-only' : 'grow'}>{title}</h1>
          {action}
        </div>
      )}
      {hideTitle && !back && !action && <h1 className="sr-only">{title}</h1>}
      {children}
    </main>
  )
}

/** A short line while a query loads, or when it fails. */
export function Status({ loading, error }: { loading?: boolean; error?: unknown }) {
  if (error) return <p role="alert" className="muted">Something went wrong. Please try again.</p>
  if (loading) return <p className="muted" aria-live="polite">Loading…</p>
  return null
}
