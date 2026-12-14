// The DataProvider choice and the TanStack Query hooks over the fake client.
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createFakeClient } from '../src/data/fake.ts'
import { useAddPlace, useLibrary, useRemoveFromLibrary, useWorld } from '../src/data/hooks.ts'
import { createDataClient, dataKind } from '../src/data/select.ts'

describe('VITE_DATA', () => {
  it('defaults to fake, and firestore falls back to the fake until it exists', async () => {
    expect(dataKind(undefined)).toBe('fake')
    expect(dataKind('fake')).toBe('fake')
    expect(dataKind('firestore')).toBe('firestore')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const c = createDataClient('firestore')
    expect(warn).toHaveBeenCalledOnce()
    expect((await c.me())?.handle).toBe('dani')
    warn.mockRestore()
  })
})

describe('hooks', () => {
  const setup = () => {
    const client = createFakeClient()
    const qc = makeQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Providers client={client} queryClient={qc}>{children}</Providers>
    )
    return { client, wrapper }
  }

  it('a write invalidates the reads it changes', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ world: useWorld(), addPlace: useAddPlace() }), { wrapper })
    await waitFor(() => expect(result.current.world.data).toBeDefined())
    expect(result.current.world.data!.nodes.some((n) => n.id === 'ev_sunday')).toBe(false)
    await act(() => result.current.addPlace.mutateAsync('SUNSOC'))
    await waitFor(() => expect(result.current.world.data!.nodes.some((n) => n.id === 'ev_sunday')).toBe(true))
  })

  it('removing from the library refreshes the library', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ lib: useLibrary(), remove: useRemoveFromLibrary() }), { wrapper })
    await waitFor(() => expect(result.current.lib.data?.some((l) => l.id === 'it_rio_anchor')).toBe(true))
    await act(() => result.current.remove.mutateAsync('it_rio_anchor'))
    await waitFor(() => expect(result.current.lib.data?.some((l) => l.id === 'it_rio_anchor')).toBe(false))
  })
})
