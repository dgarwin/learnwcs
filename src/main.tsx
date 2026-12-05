import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { groove } from './audio/engine.ts'
import { StoreProvider, createLocalStore } from './state/store.tsx'
import './styles.css'
import { provideState } from './analytics/analytics.ts'
import { startAnalytics } from './analytics/setup.ts'

// Progress is saved in this browser. Swap in an account-backed store later.
const store = createLocalStore()
groove.setMuted(store.get().muted)
provideState('progress', store.get)
startAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider store={store}>
      <App />
    </StoreProvider>
  </StrictMode>,
)
