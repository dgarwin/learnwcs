import { Component, type ErrorInfo, type ReactNode } from 'react'
import { recordError } from '../features/bugs/context.ts'

/** Last-resort boundary around the providers and router, for errors outside any route. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    recordError(error)
    console.error('App error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="screen" data-testid="screen-error" role="alert">
        <h1>Oops, a missed step</h1>
        <p className="muted">Something broke. Reload to try again.</p>
        <a className="btn btn-primary btn-block" href="/">
          Reload
        </a>
      </main>
    )
  }
}
