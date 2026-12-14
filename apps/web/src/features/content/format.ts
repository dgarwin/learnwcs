// Small shared helpers for showing content: type names, durations, links.
import type { ItemDoc, ItemType, OwnerRef } from '@8bit/shared'

export const TYPE_LABEL: Record<ItemType, string> = {
  video: 'Video', song: 'Song', playlist: 'Playlist', note: 'Note', drill: 'Drill',
}

/** What each type is in a studio (the canvas tour: TV, record player, notebook, mat). */
export const TYPE_THING: Record<ItemType, string> = {
  video: 'TV', song: 'record player', playlist: 'record player', note: 'notebook', drill: 'mat',
}

/** "4 min", "45 s", "1 h 5 min". Null for no or zero duration. */
export function humanDuration(sec: number | null | undefined): string | null {
  if (sec === null || sec === undefined || sec <= 0) return null
  if (sec < 60) return `${sec} s`
  const min = Math.round(sec / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

/** The content view for an item. */
export const itemHref = (itemId: string) => `/c/${encodeURIComponent(itemId)}`

/** An owner's studio: /s/:uid for people, /e/:eventId for events. */
export const ownerHref = (o: OwnerRef) => (o.kind === 'user' ? `/s/${o.id}` : `/e/${o.id}`)

/** "Maya’s" (a curly apostrophe, as in the mockups). */
export const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`)

/** One line for an item: "Video · 4 min". */
export function itemMeta(it: Pick<ItemDoc, 'type' | 'durationSec'>): string {
  return [TYPE_LABEL[it.type], humanDuration(it.durationSec)].filter(Boolean).join(' · ')
}
