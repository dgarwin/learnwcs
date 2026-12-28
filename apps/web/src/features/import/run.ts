// Where each group of an import goes, and doing it. Drills are made first
// (each into your library), then the collections: new ones, or added to the
// end of one of yours. Everything is private; make any of it public after.
import type { CircuitDoc, WithId } from '@8bit/shared'
import type { DataClient } from '../../data/client.ts'
import { DEFAULT_STEP_SEC } from '../training/plan.ts'
import { MAX_STEPS, type ImportGroup } from './sheet.ts'

export type Target = { kind: 'drills' } | { kind: 'new'; name: string } | { kind: 'existing'; circuitId: string }

/** Where a group goes unless you choose otherwise: your collection of that name, else a new one; no name, drills on their own. */
export function defaultTarget(g: ImportGroup, mine: readonly WithId<CircuitDoc>[]): Target {
  if (!g.name) return { kind: 'drills' }
  const same = mine.find((c) => c.name.trim().toLowerCase() === g.name.toLowerCase())
  return same ? { kind: 'existing', circuitId: same.id } : { kind: 'new', name: g.name }
}

/** How many of a group's drills fit where it goes (a collection holds MAX_STEPS); the rest become drills on their own. */
export function fits(g: ImportGroup, t: Target, mine: readonly WithId<CircuitDoc>[]): number {
  if (t.kind === 'drills') return g.drills.length
  const has = t.kind === 'existing' ? mine.find((c) => c.id === t.circuitId)?.steps.length ?? 0 : 0
  return Math.max(0, Math.min(g.drills.length, MAX_STEPS - has))
}

export interface ImportResult {
  drills: number
  collections: { id: string; name: string; added: number; isNew: boolean }[]
}

export async function runImport(
  c: DataClient, groups: readonly ImportGroup[], targets: readonly Target[], mine: readonly WithId<CircuitDoc>[],
  onProgress: (done: number, total: number) => void = () => {},
): Promise<ImportResult> {
  const total = groups.reduce((n, g) => n + g.drills.length, 0)
  let done = 0
  const result: ImportResult = { drills: 0, collections: [] }
  for (const [i, g] of groups.entries()) {
    const t = targets[i] ?? { kind: 'drills' }
    const ids: string[] = []
    for (const d of g.drills) {
      const made = await c.saveItem({
        type: 'drill', title: d.title, tags: d.tags, inStudio: false, visibility: 'private',
        ...(d.objective ? { objective: d.objective } : {}), ...(d.text ? { text: d.text } : {}), ...(d.url ? { url: d.url, provider: d.provider } : {}),
      })
      await c.saveToLibrary('item', made.id, [])
      ids.push(made.id)
      result.drills++
      onProgress(++done, total)
    }
    if (t.kind === 'drills') continue
    const room = ids.slice(0, fits(g, t, mine))
    if (room.length === 0) continue
    const steps = room.map((itemId) => ({ itemId, seconds: DEFAULT_STEP_SEC }))
    if (t.kind === 'new') {
      const made = await c.saveCircuit({ name: t.name.trim().slice(0, 60) || 'Imported', steps, published: false, visibility: 'private' })
      await c.saveToLibrary('circuit', made.id, [])
      result.collections.push({ id: made.id, name: made.name, added: room.length, isNew: true })
    } else {
      const prev = mine.find((x) => x.id === t.circuitId)
      if (!prev) continue
      const { owner: _o, createdAt: _c, totalSec: _t, id: _id, ...input } = prev
      const saved = await c.saveCircuit({ ...input, steps: [...prev.steps, ...steps] }, prev.id)
      result.collections.push({ id: saved.id, name: saved.name, added: room.length, isNew: false })
    }
  }
  return result
}
