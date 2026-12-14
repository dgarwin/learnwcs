import { Link } from 'react-router'
import { Screen } from '../ui/Screen.tsx'

export function NotFound() {
  return (
    <div className="app">
      <Screen name="not-found" title="Nothing here">
        <p className="muted">This page wandered off the dance floor.</p>
        <Link to="/" className="btn btn-primary btn-block">
          Go home
        </Link>
      </Screen>
    </div>
  )
}
