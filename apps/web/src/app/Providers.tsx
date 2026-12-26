import { firebaseWorthLoading, maybeSignedIn } from '../data/storedSession.ts'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { dataKind } from '../data/select.ts'
import { clearSharePictures } from '../share/index.ts'
import { watchAccountSwitch } from './accountSwitch.ts'
import type { DataClient } from '../data/client.ts'
import { DataProvider } from '../data/provider.tsx'
import { makeQueryClient } from './queryClient.ts'
import { forget, keep, restore } from './persist.ts'

/** Persist only the real app's own cache: tests pass their own client and query client. */
const persists = (client?: DataClient, queryClient?: QueryClient) => !client && !queryClient && dataKind() === 'firestore'

/** Data and query providers. Tests pass their own client and query client. */
export function Providers({ client, queryClient, children }: { client?: DataClient; queryClient?: QueryClient; children: ReactNode }) {
  // The last session's data, back before the first render (persist.ts): a reopened app shows at once.
  const [{ qc, restoredFor }] = useState(() => {
    const qc = queryClient ?? makeQueryClient()
    return { qc, restoredFor: persists(client, queryClient) ? restore(qc) : null }
  })
  useEffect(() => (persists(client, queryClient) ? keep(qc) : undefined), [client, queryClient, qc])
  // Another account signed in: drop everything cached for the last one.
  useEffect(() => {
    if (client || dataKind() !== 'firestore') return
    let stop = () => {}
    let gone = false
    void (async () => {
      // Kept data, but nobody is signed in on this device any more: drop it now, without waiting for Firebase.
      if (restoredFor && !(await maybeSignedIn())) {
        qc.clear()
        forget()
      }
      await firebaseWorthLoading()
      return Promise.all([import('../data/firebase.ts'), import('firebase/auth')])
    })().then(([{ getFirebase }, { onAuthStateChanged }]) => {
      if (gone) return
      const { auth } = getFirebase()
      let first = true
      stop = watchAccountSwitch((cb) => onAuthStateChanged(auth, (u) => {
        const uid = u?.uid ?? null
        // Kept data from another account, or signed out since: drop it before anyone sees more of it.
        if (first && restoredFor && uid !== restoredFor) {
          qc.clear()
          forget()
        }
        if (!uid) {
          // Signed out: nothing is kept, and nothing more gets saved (persist.ts keeps only with a dancer).
          forget()
          if (qc.getQueryData(['me'])) qc.setQueryData(['me'], null)
        }
        first = false
        cb(uid)
      }), () => {
        qc.clear()
        forget()
        clearSharePictures()
      })
    }, () => {})
    return () => {
      gone = true
      stop()
    }
  }, [client, qc, restoredFor])
  return (
    <DataProvider client={client}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </DataProvider>
  )
}
