import { DISCOVER_MIN_TEXT, SPECIAL_TAGS, type DiscoverNeed } from '@8bit/shared'
// Public or private: the one choice there is about who sees a drill or a
// collection. Public is anyone (on your studio's shelf, in links); private
// is only you. These are the fields each one keeps in step with it.
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { isPublicCircuit, isPublicItem } from '@8bit/shared'

// Private takes it out of Discover too.
export const itemPublicity = (pub: boolean) => ({ visibility: pub ? 'public' : 'private', inStudio: pub, ...(pub ? {} : { discover: false }) }) as const
export const circuitPublicity = (pub: boolean) => ({ published: pub, visibility: pub ? 'public' : 'private', ...(pub ? {} : { discover: false }) }) as const

export { isPublicCircuit, isPublicItem }

/** The fields saveItem takes, from a drill as read. */
export function itemInput({ id: _id, owner: _o, createdAt: _c, ...rest }: WithId<ItemDoc>) {
  return rest
}

/** The fields saveCircuit takes, from a collection as read. */
export function circuitInput({ id: _id, owner: _o, createdAt: _c, totalSec: _t, ...rest }: WithId<CircuitDoc>) {
  return rest
}

/** The words under a Make public switch. */
export const PUBLIC_HINT = { on: 'Anyone can see it, and it’s on your studio’s shelf', off: 'Only you can see it' } as const

/**
 * A share link's id: yours alone (your account and the drill or collection),
 * so the link is known before it's saved. Sharing again updates the same link.
 */
export const linkId = (kind: 'd' | 'c', uid: string, id: string) => `${kind}-${uid}-${id}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100)

const NEED_TEXT: Record<DiscoverNeed, string> = {
  tag: `a special tag (${SPECIAL_TAGS.map((t) => `#${t}`).join(', ')})`,
  video: 'a video',
  text: `instructions of ${DISCOVER_MIN_TEXT}+ characters`,
}

/** What's missing before Discover lists it, as a sentence: "Needs a video and instructions of 100+ characters". */
export function needsLine(needs: readonly DiscoverNeed[]): string {
  const parts = needs.map((n) => NEED_TEXT[n])
  const list = parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
  return `Not in Discover until it has ${list}`
}
