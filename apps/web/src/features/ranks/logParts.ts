// How a logged session reads in the practice log: its collections, each with
// the drills you did of it underneath, then any drills done on their own.
import type { SessionDoc } from '@8bit/shared'

export interface LogCircuit {
  id: string
  name: string
  steps: readonly { itemId: string }[]
}

export interface LogGroup {
  /** The collection, when the drills were done as part of one. */
  circuit?: { id: string; name?: string }
  drills: string[]
}

/**
 * The session's collections (saved with it, or for a session saved before
 * that, the one collection you have that holds every drill it did), each with
 * its drills, then the drills done on their own.
 */
export function logParts(s: Pick<SessionDoc, 'kind' | 'items' | 'note'> & { circuits?: string[] }, known: ReadonlyMap<string, LogCircuit>): LogGroup[] {
  const items = [...new Set(s.items)]
  let ids = s.circuits ?? []
  if (!ids.length && s.kind === 'circuit' && !s.note && items.length) {
    const guess = [...known.values()].find((c) => items.every((id) => c.steps.some((x) => x.itemId === id)))
    if (guess) ids = [guess.id]
  }
  const left = new Set(items)
  const groups: LogGroup[] = []
  for (const id of ids) {
    const c = known.get(id)
    // A collection we can't see any more: its drills are all the rest when it's the only one.
    const drills = c ? items.filter((d) => left.has(d) && c.steps.some((x) => x.itemId === d)) : ids.length === 1 ? items.filter((d) => left.has(d)) : []
    for (const d of drills) left.delete(d)
    groups.push({ circuit: { id, name: c?.name }, drills })
  }
  const loose = items.filter((d) => left.has(d))
  if (loose.length) groups.push({ drills: loose })
  return groups
}
