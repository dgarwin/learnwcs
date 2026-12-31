// Someone else's studio, as a library: their public drills, collections and
// playlists in the same list as your own library, each with Save.
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { isPublicCircuit, isPublicItem } from '../content/publicity.ts'
import { asEntries } from '../library/filter.ts'
import { PublicList } from '../library/PublicList.tsx'

export function TheirLibrary({ name, items, circuits }: { name: string; items: readonly WithId<ItemDoc>[]; circuits: readonly WithId<CircuitDoc>[] }) {
  const entries = asEntries(
    items.filter((it) => (it.type === 'drill' || it.type === 'playlist') && isPublicItem(it)),
    circuits.filter(isPublicCircuit),
  )
  return (
    <section className="stack" style={{ gap: 8 }} aria-labelledby="their-library" data-testid="their-library">
      <h2 id="their-library">{name}’s drills and collections</h2>
      <PublicList label={`${name}’s drills and collections`} entries={entries} ownerOf={() => name} empty="Nothing shared here yet." />
    </section>
  )
}
