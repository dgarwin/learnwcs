// Your sessions, for the Me tab, the practice log and the Train card: drills
// done per day, and a short name for each session.
import { useCallback, useMemo } from 'react'
import type { SessionDoc } from '@8bit/shared'
import { useLibrary, useMySessions } from '../../data/hooks.ts'
import { drillsByDay, type DrillCounts } from './progress.ts'

const KIND: Record<SessionDoc['kind'], string> = {
  // Only in sessions saved before smart drills were removed; they still show and count.
  smart: 'Smart drills',
  circuit: 'Collection',
  item: 'Drill',
  log: 'Logged practice',
}

/** Drills done per local day. Empty while loading. */
export function useDrillCounts(): DrillCounts {
  const sessions = useMySessions().data
  return useMemo(() => drillsByDay(sessions ?? []), [sessions])
}

/** "Anchor triple +2", your own words for logged practice, or the kind when the drills are gone. */
export function useSessionTitle(): (s: SessionDoc) => string {
  const library = useLibrary()
  const titles = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of library.data ?? []) {
      if (e.item) m.set(e.item.id, e.item.title)
      if (e.circuit) m.set(e.circuit.id, e.circuit.name)
    }
    return m
  }, [library.data])
  return useCallback((s: SessionDoc) => {
    if (s.note) return s.note
    const named = s.items.map((id) => titles.get(id)).filter((t): t is string => !!t)
    if (named.length === 0) return KIND[s.kind]
    return named.length === 1 ? named[0] : `${named[0]} +${named.length - 1}`
  }, [titles])
}
