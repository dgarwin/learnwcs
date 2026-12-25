// Opening fast: the last session's data comes back before the first render,
// for that account only.
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cachedUid, forget, keep, restore, snapshot } from '../src/app/persist.ts'

const NOW = Date.parse('2026-12-14T18:00:00.000Z')

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  }
}

function filled() {
  const qc = new QueryClient()
  qc.setQueryData(['me'], { id: 'u_ana', displayName: 'Ana' })
  qc.setQueryData(['library'], [{ id: 'it_1' }])
  qc.setQueryData(['myStats'], { days: {} })
  qc.setQueryData(['leaderboard', 'global'], { rows: [] }) // not kept: other people's data
  return qc
}

afterEach(() => vi.useRealTimers())

describe('persist', () => {
  it('keeps only your own screens, for the signed-in dancer', () => {
    const s = snapshot(filled(), NOW)!
    expect(s.uid).toBe('u_ana')
    expect(s.queries.map((q) => q.key[0]).sort()).toEqual(['library', 'me', 'myStats'])
  })

  it('keeps nothing while signed out', () => {
    const qc = filled()
    qc.setQueryData(['me'], null)
    expect(snapshot(qc, NOW)).toBeNull()
  })

  it('restores into a new cache as old data, so it shows at once and refetches', () => {
    const store = memory()
    store.setItem('8bit:cache:v1', JSON.stringify(snapshot(filled(), NOW)))
    const qc = new QueryClient()
    expect(restore(qc, store, NOW + 60_000)).toBe('u_ana')
    expect(qc.getQueryData(['library'])).toEqual([{ id: 'it_1' }])
    expect(qc.getQueryState(['library'])!.dataUpdatedAt).toBe(1)
    expect(qc.getQueryData(['leaderboard', 'global'])).toBeUndefined()
    expect(cachedUid(store)).toBe('u_ana')
  })

  it('drops data more than two weeks old, and anything unreadable', () => {
    const store = memory()
    store.setItem('8bit:cache:v1', JSON.stringify(snapshot(filled(), NOW)))
    expect(restore(new QueryClient(), store, NOW + 15 * 86_400_000)).toBeNull()
    expect(store.getItem('8bit:cache:v1')).toBeNull()
    store.setItem('8bit:cache:v1', '{not json')
    expect(restore(new QueryClient(), store, NOW)).toBeNull()
  })

  it('saves as data arrives (at most once a second), and forget drops it', () => {
    vi.useFakeTimers()
    const store = memory()
    const qc = new QueryClient()
    const stop = keep(qc, store)
    qc.setQueryData(['me'], { id: 'u_ana' })
    void qc.fetchQuery({ queryKey: ['library'], queryFn: () => [{ id: 'it_2' }] })
    return vi.waitFor(() => {
      vi.advanceTimersByTime(1100)
      expect(JSON.parse(store.getItem('8bit:cache:v1')!).queries.map((q: { key: string[] }) => q.key[0]).sort()).toEqual(['library', 'me'])
    }).then(() => {
      forget(store)
      expect(cachedUid(store)).toBeNull()
      stop()
    })
  })
})
