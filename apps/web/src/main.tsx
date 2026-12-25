import '@fontsource/pixelify-sans/500.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource/figtree/400.css'
import '@fontsource/figtree/600.css'
import '@fontsource/figtree/700.css'
import './styles/tokens.css'
import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { provideState } from './analytics/analytics.ts'
import { startAnalytics } from './analytics/setup.ts'
import { trackScreen } from './analytics/activity.ts'
import { AppErrorBoundary } from './app/AppErrorBoundary.tsx'
import { recordScreen, startBugContext } from './features/bugs/context.ts'
import { startOpenedSignal } from './app/opened.ts'
import { Providers } from './app/Providers.tsx'
import { PwaMount } from './app/PwaMount.tsx'
import { createAppRouter } from './app/routes.tsx'

const router = createAppRouter()
provideState('route', () => router.state.location.pathname)
// Which screen you're on, by name (activity.ts): never the path, which can hold ids.
trackScreen(router.state.location.pathname)
router.subscribe((s) => trackScreen(s.location.pathname))
// The last screens and errors, for a bug report (features/bugs).
startBugContext()
recordScreen(router.state.location.pathname)
router.subscribe((s) => recordScreen(s.location.pathname))
startAnalytics()
startOpenedSignal()

// ---- WS-LAUNCH ----
// The built stylesheets load without blocking paint (vite.config.ts asyncCss);
// render once they are in, so the app never shows unstyled. Gives up after 4 s.
function stylesReady(): Promise<unknown> {
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[data-async-css]')]
  const waits = links
    .filter((l) => !(l.rel === 'stylesheet' && l.sheet))
    .map((l) => new Promise((done) => {
      l.addEventListener('load', done, { once: true })
      l.addEventListener('error', done, { once: true })
    }))
  return Promise.race([Promise.all(waits), new Promise((done) => setTimeout(done, 4000))])
}
// ---- end WS-LAUNCH ----

void stylesReady().then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <Providers>
        <RouterProvider router={router} />
        <PwaMount router={router} />
      </Providers>
    </AppErrorBoundary>
  </StrictMode>,
))
