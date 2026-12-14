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
import { AppErrorBoundary } from './app/AppErrorBoundary.tsx'
import { startOpenedSignal } from './app/opened.ts'
import { Providers } from './app/Providers.tsx'
import { PwaMount } from './app/PwaMount.tsx'
import { createAppRouter } from './app/routes.tsx'

const router = createAppRouter()
provideState('route', () => router.state.location.pathname)
startAnalytics()
startOpenedSignal()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <Providers>
        <RouterProvider router={router} />
        <PwaMount router={router} />
      </Providers>
    </AppErrorBoundary>
  </StrictMode>,
)
