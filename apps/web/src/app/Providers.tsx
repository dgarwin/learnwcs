import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import type { DataClient } from '../data/client.ts'
import { DataProvider } from '../data/provider.tsx'
import { makeQueryClient } from './queryClient.ts'

/** Data and query providers. Tests pass their own client and query client. */
export function Providers({ client, queryClient, children }: { client?: DataClient; queryClient?: QueryClient; children: ReactNode }) {
  const [qc] = useState(() => queryClient ?? makeQueryClient())
  return (
    <DataProvider client={client}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </DataProvider>
  )
}
