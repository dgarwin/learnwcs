import type { ItemDoc, WithId } from '@8bit/shared'
import { useDiscoverCollections, useDiscoverDrills, useItemsById, useTopDrills } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { asEntries } from '../library/filter.ts'
import { PublicList } from '../library/PublicList.tsx'
import { TopDrillMark } from './TopDrillMark.tsx'
import './discover.css'

/**
 * Discover: other dancers' public drills and collections, in the same list as
 * your library (search, tags, sort), each with Save. Top drills, the 20 most
 * copied, carry the mark.
 */
export function Discover() {
  const drills = useDiscoverDrills()
  const collections = useDiscoverCollections()
  const top = useTopDrills()
  const copies = new Map((top.data ?? []).map((t) => [t.id, t.copies]))
  const topItems = useItemsById((top.data ?? []).map((t) => t.id))
  const byId = new Map<string, WithId<ItemDoc>>()
  for (const r of topItems) if (r.data) byId.set(r.data.id, r.data)
  for (const it of drills.data ?? []) byId.set(it.id, it)
  const entries = asEntries([...byId.values()], collections.data ?? [])
  const loaded = !!drills.data && !!collections.data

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
        empty="Nothing here yet. When dancers put drills on Discover, they show up here."
      />
    </Screen>
  )
}
