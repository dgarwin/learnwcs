import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { dataKind } from '../data/select.ts'
import { clearSharePictures } from '../share/index.ts'
import { watchAccountSwitch } from './accountSwitch.ts'
import type { DataClient } from '../data/client.ts'
import { DataProvider } from '../data/provider.tsx'
import { makeQueryClient } from './queryClient.ts'

/** Data and query providers. Tests pass their own client and query client. */
export function Providers({ client, queryClient, children }: { client?: DataClient; queryClient?: QueryClient; children: ReactNode }) {
  const [qc] = useState(() => queryClient ?? makeQueryClient())
  // Another account signed in: drop everything cached for the last one.
  useEffect(() => {
    if (client || dataKind() !== 'firestore') return
    let stop = () => {}
    let gone = false
    void Promise.all([import('../data/firebase.ts'), import('firebase/auth')]).then(([{ getFirebase }, { onAuthStateChanged }]) => {
      if (gone) return
      const { auth } = getFirebase()
      stop = watchAccountSwitch((cb) => onAuthStateChanged(auth, (u) => cb(u?.uid ?? null)), () => {
        qc.clear()
        clearSharePictures()
      })
    }, () => {})
    return () => {
      gone = true
      stop()
    }
  }, [client, qc])
  return (
    <DataProvider client={client}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </DataProvider>
  )
}
