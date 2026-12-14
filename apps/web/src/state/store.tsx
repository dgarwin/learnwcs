// Progress lives behind a small store interface, so screens never care where
// it is kept. Today it is saved in the browser's localStorage, so a refresh
// brings you back to where you were. Accounts can be added later by writing
// another ProgressStore (an API keyed to a user) and passing it to
// <StoreProvider>; no screen needs to change.
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Role } from '../content/types'

export interface SavedWord {
  week: number
  stage: string
  word: string
}

/** Where the learner is. `step` is the step within a stage; -1 means its last step. */
export type Place =
  | { name: 'learn' }
  /** The game for a week, with that week's sections below it. */
  | { name: 'game'; week: number }
  | { name: 'week'; week: number }
  | { name: 'lesson'; week: number; stage: number; step: number }
  | { name: 'done'; week: number; stage: number; score: number }

export interface Progress {
  role: Role | null
  /** Best score (0..1) per completed stage, keyed "week:stageId". */
  stages: Record<string, number>
  words: SavedWord[]
  bpm: number
  muted: boolean
  place: Place
  /** 2 since Part 1 was split in two (Dance Fundamentals, Partner Dance Fundamentals). */
  parts?: number
}

export interface ProgressStore {
  get(): Progress
  subscribe(fn: () => void): () => void
  setRole(role: Role): void
  setMuted(muted: boolean): void
  setPlace(place: Place): void
  completeStage(key: string, score: number): void
  addWords(words: SavedWord[]): void
  /** Erase all progress and start again. */
  reset(): void
}

const EMPTY: Progress = { role: null, stages: {}, words: [], bpm: 92, muted: false, place: { name: 'learn' }, parts: 2 }

/**
 * Progress saved before Part 1 was split in two: old Part 1 counts as both new Parts 1 and 2,
 * and old Parts 2, 3 and 4 are now 3, 4 and 5.
 */
export function migrate(p: Progress): Progress {
  if (p.parts === 2) return p
  const shift = (n: number) => (n >= 2 ? n + 1 : n)
  const stages: Record<string, number> = {}
  for (const [k, v] of Object.entries(p.stages)) {
    const [w, id] = k.split(':')
    const n = Number(w)
    stages[`${shift(n)}:${id}`] = v
    if (n === 1) stages[`2:${id}`] = v
  }
  const place = 'week' in p.place ? { ...p.place, week: shift(p.place.week) } : p.place
  return { ...p, stages, place, words: p.words.map((x) => ({ ...x, week: shift(x.week) })), parts: 2 }
}

export function createMemoryStore(initial: Progress = EMPTY, onChange?: (p: Progress) => void): ProgressStore {
  let state = initial
  const subs = new Set<() => void>()
  const set = (next: Progress) => {
    state = next
    onChange?.(state)
    subs.forEach((fn) => fn())
  }
  return {
    get: () => state,
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    setRole: (role) => set({ ...state, role }),
    setMuted: (muted) => set({ ...state, muted }),
    setPlace: (place) => set({ ...state, place }),
    completeStage: (key, score) => set({ ...state, stages: { ...state.stages, [key]: Math.max(score, state.stages[key] ?? 0) } }),
    addWords: (words) => set({ ...state, words: [...state.words, ...words] }),
    reset: () => set(EMPTY),
  }
}

// Kept from the app's first name, so saved progress carries over.
const KEY = 'boogie-buddy:progress:v1'

/** Same as the memory store, but saved to localStorage on every change. Falls back to memory if storage is unavailable. */
export function createLocalStore(): ProgressStore {
  let initial = EMPTY
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) initial = migrate({ ...EMPTY, parts: undefined, ...(JSON.parse(raw) as Partial<Progress>) })
  } catch {
    /* private mode, blocked storage or bad data: start fresh */
  }
  return createMemoryStore(initial, (p) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p))
    } catch {
      /* storage full or blocked: keep going in memory */
    }
  })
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
