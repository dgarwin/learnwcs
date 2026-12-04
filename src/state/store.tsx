// Progress lives behind a small store interface. This proof of concept keeps
// it in memory, so a refresh starts over. Accounts and saved progress can be
// added later by writing another ProgressStore (localStorage, an API) and
// passing it to <StoreProvider>; no screen needs to change.
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Role } from '../content/types'

export interface SavedWord {
  week: number
  stage: string
  word: string
}

export interface Progress {
  role: Role | null
  /** Best score (0..1) per completed stage, keyed "week:stageId". */
  stages: Record<string, number>
  words: SavedWord[]
  bpm: number
}

export interface ProgressStore {
  get(): Progress
  subscribe(fn: () => void): () => void
  setRole(role: Role): void
  setBpm(bpm: number): void
  completeStage(key: string, score: number): void
  addWords(words: SavedWord[]): void
}

export function createMemoryStore(): ProgressStore {
  let state: Progress = { role: null, stages: {}, words: [], bpm: 92 }
  const subs = new Set<() => void>()
  const set = (next: Progress) => {
    state = next
    subs.forEach((fn) => fn())
  }
  return {
    get: () => state,
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    setRole: (role) => set({ ...state, role }),
    setBpm: (bpm) => set({ ...state, bpm }),
    completeStage: (key, score) => set({ ...state, stages: { ...state.stages, [key]: Math.max(score, state.stages[key] ?? 0) } }),
    addWords: (words) => set({ ...state, words: [...state.words, ...words] }),
  }
}

const Ctx = createContext<ProgressStore | null>(null)

export function StoreProvider({ store, children }: { store: ProgressStore; children: ReactNode }) {
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore(): ProgressStore {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}

export function useProgress(): Progress {
  const s = useStore()
  return useSyncExternalStore(s.subscribe, s.get)
}

export const stageKey = (week: number, stageId: string) => `${week}:${stageId}`
