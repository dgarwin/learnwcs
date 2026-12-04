import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { groove } from './audio/engine.ts'
import { StoreProvider, createLocalStore } from './state/store.tsx'
import './styles.css'

// Progress is saved in this browser. Swap in an account-backed store later.
const store = createLocalStore()
groove.setMuted(store.get().muted)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider store={store}>
      <App />
    </StoreProvider>
  </StrictMode>,
)
