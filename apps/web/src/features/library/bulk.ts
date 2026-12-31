// Bulk edits in the library (long press a row to pick): add or remove a tag
// on everything picked, or delete it all. Deleting takes what you made away
// for good, and takes what others made out of your library.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { DataClient, LibraryEntry } from '../../data/client.ts'
import { useDataClient } from '../../data/context.ts'
import { itemInput } from '../content/publicity.ts'
import { isMine } from './edit.ts'
import { normTag, tagsOf } from './filter.ts'

/** A library entry holds up to 10 of your own tags. */
const MAX_TAGS = 10

/** Adds or removes one tag on each entry. Returns how many changed, and how many were already full (10 tags). */
export async function bulkTag(c: DataClient, entries: readonly LibraryEntry[], raw: string, add: boolean, meId: string | undefined): Promise<{ changed: number; full: number }> {
  const tag = normTag(raw)
  let changed = 0
  let full = 0
  if (!tag) return { changed, full }
  for (const e of entries) {
    const has = tagsOf(e).includes(tag)
    if (add) {
      if (has) continue
      if (e.tags.length >= MAX_TAGS) {
        full++
        continue
      }
      await c.tagInLibrary(e.id, [...e.tags, tag])
      changed++
      continue
    }
    if (!has) continue
    if (e.tags.some((t) => normTag(t) === tag)) await c.tagInLibrary(e.id, e.tags.filter((t) => normTag(t) !== tag))
    // A tag on the drill itself goes too, if it's yours to change.
    if (e.item && isMine(e, meId) && e.item.tags.some((t) => normTag(t) === tag)) {
      await c.saveItem({ ...itemInput(e.item), tags: e.item.tags.filter((t) => normTag(t) !== tag) }, e.item.id)
    }
    changed++
  }
  return { changed, full }
}

/** Deletes each entry: yours for good, someone else's from your library. */
export async function bulkDelete(c: DataClient, entries: readonly LibraryEntry[], meId: string | undefined): Promise<void> {
  for (const e of entries) {
    if (isMine(e, meId) && e.item) await c.deleteItem(e.item.id)
    else if (isMine(e, meId) && e.circuit) await c.deleteCircuit(e.circuit.id)
    else await c.removeFromLibrary(e.id)
  }
}

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  for (const k of ['library', 'items', 'item', 'circuits', 'circuit', 'profile']) void qc.invalidateQueries({ queryKey: [k] })
}

export function useBulkTag() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { entries: readonly LibraryEntry[]; tag: string; add: boolean; meId: string | undefined }) => bulkTag(c, v.entries, v.tag, v.add, v.meId),
    onSettled: () => refresh(qc),
  })
}

export function useBulkDelete() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { entries: readonly LibraryEntry[]; meId: string | undefined }) => bulkDelete(c, v.entries, v.meId),
    onSettled: () => refresh(qc),
  })
}
