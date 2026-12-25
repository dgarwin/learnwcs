import { useEffect } from 'react'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { recordError } from '../features/bugs/context.ts'
import { Screen } from '../ui/Screen.tsx'
import { NotFound } from './NotFound.tsx'

/** The router's error boundary: a render or loader error anywhere below shows this instead of a blank page. */
export function RouteError() {
  const error = useRouteError()
  useEffect(() => recordError(error), [error])
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  const message = error instanceof Error ? error.message : isRouteErrorResponse(error) ? error.statusText : String(error)
  return (
    <div className="app">
      <Screen name="error" title="Oops, a missed step">
        <p className="muted">Something broke on this screen. Try again, or head home.</p>
        <pre className="card muted" style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>
          {message}
        </pre>
        <button type="button" className="btn btn-block" onClick={() => window.location.reload()}>
          Try again
        </button>
        <Link to="/" className="btn btn-primary btn-block">
          Go home
        </Link>
        <Link to="/settings/bug" className="btn btn-block" data-testid="error-report-bug">
          Report this bug
        </Link>
      </Screen>
    </div>
  )
}
