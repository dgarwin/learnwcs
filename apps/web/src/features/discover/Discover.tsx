import { inDiscover, isSpecialTag, type ItemDoc, type WithId } from '@8bit/shared'
import { useDiscoverCollections, useDiscoverDrills, useItemsById, useTopDrills } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { asEntries } from '../library/filter.ts'
import { PublicList } from '../library/PublicList.tsx'
import { TopDrillMark } from './TopDrillMark.tsx'
import './discover.css'

/**
 * Discover: other dancers' public drills and collections, in the same list as
 * your library (search, sort, the special tags only), each with Save. Top
 * drills, the 20 most copied, carry the mark. A drill is here while it has a
 * special tag, a video and instructions (inDiscover); a collection while one
 * of its drills is, filed under its drills' special tags.
 */
export function Discover() {
  const drills = useDiscoverDrills()
  const collections = useDiscoverCollections()
  const top = useTopDrills()
  const copies = new Map((top.data ?? []).map((t) => [t.id, t.copies]))
  const topItems = useItemsById((top.data ?? []).map((t) => t.id))
  const byId = new Map<string, WithId<ItemDoc>>()
  for (const r of topItems) if (r.data && inDiscover(r.data)) byId.set(r.data.id, r.data)
  for (const it of drills.data ?? []) byId.set(it.id, it)
  const stepIds = [...new Set((collections.data ?? []).flatMap((c) => c.steps.map((s) => s.itemId)))]
  const steps = useItemsById(stepIds)
  const ready = new Map<string, WithId<ItemDoc>>()
  for (const r of steps) if (r.data && inDiscover(r.data)) ready.set(r.data.id, r.data)
  const shownCollections = (collections.data ?? []).filter((c) => c.steps.some((s) => ready.has(s.itemId)))
  const entries = asEntries([...byId.values()], shownCollections).map((e) =>
    e.circuit ? { ...e, tags: [...new Set(e.circuit.steps.flatMap((s) => ready.get(s.itemId)?.tags.filter(isSpecialTag) ?? []))] } : e)
  const stepsLoaded = steps.every((r) => !r.isPending)
  const loaded = !!drills.data && !!collections.data && stepsLoaded

  return (
    <Screen name="discover" title="Discover">
      <p className="muted discover-lede">Drills and collections other dancers made public. Save any to your library.</p>
      <Status loading={!loaded && !drills.error && !collections.error} error={drills.error ?? collections.error} />
      <PublicList
        label="Discover"
        entries={entries}
        loaded={loaded}
        ownerOf={(e) => e.item?.ownerName ?? e.circuit?.ownerName ?? ''}
        badge={(e) => (copies.has(e.id) ? <TopDrillMark /> : null)}
        specialOnly
        empty="Nothing here yet. When dancers put drills on Discover, they show up here."
      />
    </Screen>
  )
}
