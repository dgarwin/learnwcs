// Bulk edits in the library (long press a row to pick): add or remove a tag
// on everything picked, make what you made public or private, put it on
// Discover or take it off, or delete it all. Deleting takes what you made
// away for good, and takes what others made out of your library.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { DataClient, LibraryEntry } from '../../data/client.ts'
import { useDataClient } from '../../data/context.ts'
import { setPublic } from '../../data/hooks.ts'
import { circuitInput, circuitPublicity, isPublicCircuit, isPublicItem, itemInput, itemPublicity } from '../content/publicity.ts'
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

export type Visibility = 'public' | 'private' | 'discover' | 'undiscover'

/**
 * Public or private, on Discover or off, for each entry you made (others'
 * aren't yours to change: they're counted as skipped). Discover needs public,
 * so putting something private on Discover makes it public too.
 */
export async function bulkVisibility(c: DataClient, entries: readonly LibraryEntry[], to: Visibility, meId: string | undefined): Promise<{ changed: number; skipped: number }> {
  let changed = 0
  let skipped = 0
  for (const e of entries) {
    if (!isMine(e, meId)) {
      skipped++
      continue
    }
    const it = e.item
    const ci = e.circuit
    const pub = it ? isPublicItem(it) : ci ? isPublicCircuit(ci) : false
    const disc = !!(it?.discover ?? ci?.discover)
    if (to === 'public' || to === 'private') {
      if (pub === (to === 'public')) continue
      if (it) await setPublic(c, { kind: 'item', item: it, pub: to === 'public' })
      else if (ci) await setPublic(c, { kind: 'circuit', circuit: ci, pub: to === 'public' })
      changed++
      continue
    }
    const on = to === 'discover'
    if (disc === on && (pub || !on)) continue
    if (on && !pub) {
      // Public first (a collection's drills of yours too), then on Discover.
      if (it) await setPublic(c, { kind: 'item', item: it, pub: true })
      else if (ci) await setPublic(c, { kind: 'circuit', circuit: ci, pub: true })
    }
    if (it) await c.saveItem({ ...itemInput(it), ...(on ? itemPublicity(true) : {}), discover: on }, it.id)
    else if (ci) await c.saveCircuit({ ...circuitInput(ci), ...(on ? circuitPublicity(true) : {}), discover: on }, ci.id)
    changed++
  }
  return { changed, skipped }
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

export function useBulkVisibility() {
  const c = useDataClient()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { entries: readonly LibraryEntry[]; to: Visibility; meId: string | undefined }) => bulkVisibility(c, v.entries, v.to, v.meId),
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
