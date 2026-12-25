// Share links for a drill or a collection (/shared/:shareId): what a link
// carries, sharing one, and saving a copy of one into your own library.
import type { CircuitDoc, ItemDoc, ShareDoc, SharedDrill, WithId } from '@8bit/shared'
import type { DataClient, ShareInput } from '../../data/client.ts'
import { shareLink, type ShareOutcome } from '../content/share.ts'

const VIDEO = /^https:\/\/(www\.youtube\.com|www\.instagram\.com)\/.+/

/** A drill as a link shows it: its name, how to do it and its video. */
export function sharedDrill(item: Pick<ItemDoc, 'title' | 'text' | 'url' | 'provider'>, seconds?: number): SharedDrill {
  return {
    title: item.title.slice(0, 100),
    ...(item.text ? { text: item.text.slice(0, 2000) } : {}),
    ...(item.url && VIDEO.test(item.url) ? { url: item.url, ...(item.provider ? { provider: item.provider } : {}) } : {}),
    ...(seconds !== undefined ? { seconds } : {}),
  }
}

export const drillShare = (item: WithId<ItemDoc>): { input: ShareInput; id: string } => ({
  id: `d-${item.id}`,
  input: { kind: 'drill', title: item.title.slice(0, 100), drills: [sharedDrill(item)] },
})

/** A collection's link: its drills in order, at their lengths. Drills that are gone are left out. */
export function collectionShare(c: WithId<CircuitDoc>, items: ReadonlyMap<string, ItemDoc>): { input: ShareInput; id: string } {
  const drills = c.steps.flatMap((s) => {
    const it = items.get(s.itemId)
    return it ? [sharedDrill(it, s.seconds)] : []
  })
  return { id: `c-${c.id}`, input: { kind: 'collection', title: c.name.slice(0, 100), drills } }
}

export const sharedUrl = (shareId: string, origin = window.location.origin) => `${origin}/shared/${encodeURIComponent(shareId)}`

const MSG: Record<ShareOutcome, string> = {
  shared: 'Shared.',
  copied: 'Link copied. Anyone can open it, no sign-in needed.',
  cancelled: '',
  failed: 'Couldn’t share from here. Try again in a moment.',
}

/** Makes the link (or refreshes it) and opens the share sheet. Returns the line to show. */
export async function shareThing(client: DataClient, what: { input: ShareInput; id: string }): Promise<string> {
  if (!what.input.drills.length) return 'There’s nothing in it to share yet.'
  let id: string
  try {
    id = await client.share(what.input, what.id)
  } catch {
    return 'Couldn’t make a link just now. Try again in a moment.'
  }
  const noun = what.input.kind === 'drill' ? 'drill' : 'collection'
  return MSG[await shareLink({ title: what.input.title, text: `A ${noun} to practice: ${what.input.title} (8 Bit WCS)`, url: sharedUrl(id) })]
}

/** Saves your own copy: its drills into your library, then the collection. Returns where it now lives. */
export async function saveSharedCopy(client: DataClient, s: ShareDoc): Promise<string> {
  const ids: string[] = []
  for (const d of s.drills) {
    const it = await client.saveItem({
      type: 'drill', title: d.title, tags: [], inStudio: false, visibility: 'friends',
      ...(d.text ? { text: d.text } : {}),
      ...(d.url ? { url: d.url, ...(d.provider ? { provider: d.provider } : {}) } : {}),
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
