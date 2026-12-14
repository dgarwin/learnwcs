import { useState, type ReactNode } from 'react'
import type { DataClient } from './client.ts'
import { DataContext } from './context.ts'
import { createDataClient } from './select.ts'

/** Holds the app's DataClient. Pass `client` in tests; otherwise VITE_DATA picks one (fake by default). */
export function DataProvider({ client, children }: { client?: DataClient; children: ReactNode }) {
  const [value] = useState<DataClient>(() => client ?? createDataClient())
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}
