// Small shared helpers for showing content: type names, durations, links.
import type { ItemDoc, OwnerRef } from '@8bit/shared'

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

/** One line for a drill: "Drill · 4 min". */
export function itemMeta(it: Pick<ItemDoc, 'durationSec'>): string {
  return ['Drill', humanDuration(it.durationSec)].filter(Boolean).join(' · ')
}
