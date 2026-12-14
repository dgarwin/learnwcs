import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { Screen } from '../ui/Screen.tsx'
import { NotFound } from './NotFound.tsx'

/** The router's error boundary: a render or loader error anywhere below shows this instead of a blank page. */
export function RouteError() {
  const error = useRouteError()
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
      </Screen>
    </div>
  )
}
