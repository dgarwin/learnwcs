// Share links for a drill or a collection (/shared/:shareId): what a link
// carries, sharing one, and saving a copy of one into your own library.
import type { CircuitDoc, ItemDoc, ShareDoc, SharedDrill, WithId } from '@8bit/shared'
import type { DataClient, ShareInput } from '../../data/client.ts'
import { shareLink, type ShareOutcome } from '../content/share.ts'
import { SONG_URL } from '../../media/spotify.ts'

const VIDEO = /^https:\/\/(www\.youtube\.com|www\.instagram\.com)\/.+/

/** A drill as a link shows it: its name, how to do it and its video. */
export function sharedDrill(item: Pick<ItemDoc, 'title' | 'text' | 'url' | 'provider' | 'song'>, seconds?: number): SharedDrill {
  return {
    title: item.title.slice(0, 100),
    ...(item.text ? { text: item.text.slice(0, 2000) } : {}),
    ...(item.url && VIDEO.test(item.url) ? { url: item.url, ...(item.provider ? { provider: item.provider } : {}) } : {}),
    ...(item.song && SONG_URL.test(item.song) ? { song: item.song } : {}),
    ...(seconds !== undefined ? { seconds } : {}),
  }
}

/**
 * A link's id: yours alone (your account and the drill or collection), so the
 * link is known before it's saved and the share sheet opens straight away.
 * Sharing again updates the same link.
 */
const linkId = (kind: 'd' | 'c', uid: string, id: string) => `${kind}-${uid}-${id}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100)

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

const MSG: Record<ShareOutcome, string> = {
  shared: 'Shared.',
  copied: 'Link copied. Anyone can open it, no sign-in needed.',
  cancelled: '',
  failed: 'Couldn’t share from here. Try again in a moment.',
}

/**
 * Opens the share sheet at once with the link, while the link is saved
 * alongside (the server can take a moment, and phones only open the sheet
 * straight from a tap). Returns the line to show.
 */
export async function shareThing(client: DataClient, what: { input: ShareInput; id: string }): Promise<string> {
  if (!what.input.drills.length) return 'There’s nothing in it to share yet.'
  const saving = client.share(what.input, what.id).then((id) => ({ id }), () => null)
  const noun = what.input.kind === 'drill' ? 'drill' : 'collection'
  const shared = await shareLink({ title: what.input.title, text: `A ${noun} to practice: ${what.input.title} (8 Bit WCS)`, url: sharedUrl(what.id) })
  const saved = await saving
  if (!saved) return shared === 'cancelled' ? '' : 'The link didn’t save. Tap Share again in a moment.'
  // Ids are yours alone, so this is the link you sent; just in case it isn't, the right one goes on the clipboard.
  if (saved.id !== what.id) {
    await navigator.clipboard?.writeText(sharedUrl(saved.id)).catch(() => {})
    return 'That link changed: the new one is copied. Send that one instead.'
  }
  return MSG[shared]
}

/** Saves your own copy: its drills into your library, then the collection. Returns where it now lives. */
export async function saveSharedCopy(client: DataClient, s: ShareDoc): Promise<string> {
  const ids: string[] = []
  for (const d of s.drills) {
    const it = await client.saveItem({
      type: 'drill', title: d.title, tags: [], inStudio: false, visibility: 'friends',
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
