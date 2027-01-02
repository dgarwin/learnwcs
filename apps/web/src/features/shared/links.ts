// Share links for a drill or a collection (/shared/:shareId): what a link
// carries, sharing one, and saving a copy of one into your own library.
import { WebLink, type CircuitDoc, type ItemDoc, type ShareDoc, type SharedDrill, type WithId } from '@8bit/shared'
import type { DataClient, ShareInput } from '../../data/client.ts'
import { SONG_URL } from '../../media/spotify.ts'
import { linkId } from '../content/publicity.ts'


/** A drill as a link shows it: its name, its goal, how to do it and its video or link (any site). */
export function sharedDrill(item: Pick<ItemDoc, 'title' | 'objective' | 'text' | 'url' | 'provider' | 'song'>, seconds?: number): SharedDrill {
  return {
    title: item.title.slice(0, 100),
    ...(item.objective ? { objective: item.objective.slice(0, 300) } : {}),
    ...(item.text ? { text: item.text.slice(0, 2000) } : {}),
    ...(item.url && WebLink.safeParse(item.url).success ? { url: item.url, ...(item.provider ? { provider: item.provider } : {}) } : {}),
    ...(item.song && SONG_URL.test(item.song) ? { song: item.song } : {}),
    ...(seconds !== undefined ? { seconds } : {}),
  }
}

export { linkId }

export const drillShare = (item: WithId<ItemDoc>, uid: string): { input: ShareInput; id: string } => ({
  id: linkId('d', uid, item.id),
  input: { kind: 'drill', title: item.title.slice(0, 100), drills: [sharedDrill(item)] },
})

/** A collection's link: its drills in order, at their lengths. Drills that are gone are left out. */
export function collectionShare(c: WithId<CircuitDoc>, items: ReadonlyMap<string, ItemDoc>, uid: string): { input: ShareInput; id: string } {
  const drills = c.steps.flatMap((s) => {
    const it = items.get(s.itemId)
    return it ? [sharedDrill(it, s.seconds)] : []
  })
  return { id: linkId('c', uid, c.id), input: { kind: 'collection', title: c.name.slice(0, 100), drills } }
}

export const sharedUrl = (shareId: string, origin = window.location.origin) => `${origin}/shared/${encodeURIComponent(shareId)}`

/** Saves your own copy: its drills into your library, then the collection. Returns where it now lives. */
export async function saveSharedCopy(client: DataClient, s: ShareDoc): Promise<string> {
  const ids: string[] = []
  for (const d of s.drills) {
    const it = await client.saveItem({
      type: 'drill', title: d.title, tags: [], inStudio: false, visibility: 'private',
      ...(d.objective ? { objective: d.objective } : {}),
      ...(d.text ? { text: d.text } : {}),
      ...(d.url ? { url: d.url, ...(d.provider ? { provider: d.provider } : {}) } : {}),
      ...(d.song ? { song: d.song } : {}),
    })
    await client.saveToLibrary('item', it.id)
    ids.push(it.id)
  }
  if (s.kind === 'drill') return `/c/${encodeURIComponent(ids[0])}`
  const c = await client.saveCircuit({
    name: s.title.slice(0, 60),
    steps: ids.map((itemId, i) => ({ itemId, seconds: s.drills[i].seconds ?? 60 })),
    published: false,
  })
  await client.saveToLibrary('circuit', c.id)
  return `/circuits/${encodeURIComponent(c.id)}`
}
