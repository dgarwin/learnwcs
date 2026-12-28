import type { ReactNode } from 'react'
import { ScreenHead } from './ScreenHead.tsx'

interface ScreenProps {
  /** data-testid becomes `screen-<name>`. */
  name: string
  title: ReactNode
  /** Hide the h1 visually (screens whose mockup has no visible title, e.g. the map). */
  hideTitle?: boolean
  /**
   * Shows the 44×44 back arrow. A path: back to the page you came from, or to
   * this path when there is none. A function: a button that runs it.
   */
  back?: string | (() => void)
  /** Shown at the right of the title row. */
  action?: ReactNode
  children?: ReactNode
}

/** The frame every route renders: a test id and the shared header (ScreenHead). */
export function Screen({ name, title, hideTitle, back, action, children }: ScreenProps) {
  return (
    <main className="screen" data-testid={`screen-${name}`}>
      <ScreenHead title={title} hideTitle={hideTitle} back={back} action={action} />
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
