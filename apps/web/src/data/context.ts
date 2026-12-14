import { createContext, useContext } from 'react'
import type { DataClient } from './client.ts'

export const DataContext = createContext<DataClient | null>(null)

/** The DataClient from the nearest <DataProvider>. */
export function useDataClient(): DataClient {
  const c = useContext(DataContext)
  if (!c) throw new Error('useDataClient needs a <DataProvider> above it')
  return c
}
