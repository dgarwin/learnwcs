import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { StoreProvider, createMemoryStore } from './state/store.tsx'
import './styles.css'

// Swap createMemoryStore() for a persistent store when accounts arrive.
const store = createMemoryStore()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider store={store}>
      <App />
    </StoreProvider>
  </StrictMode>,
)
