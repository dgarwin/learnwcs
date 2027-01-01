// Discover: other dancers' public drills and collections, to find and save
// (copy) into your library. "Top drill" marks the 20 most copied: public
// drills saved to the most libraries of people other than their owner,
// counted daily by the jobs service (services/jobs discover) into
// discover/top. The house coach's starter content is left out of both: every
// new dancer gets it anyway.
import { z } from 'zod'

/** How many drills get the "Top drill" mark. */
export const TOP_DRILLS = 20

/** How many of the newest public drills (and collections) Discover lists. */
export const DISCOVER_LIMIT = 60

export const DiscoverTopDoc = z.strictObject({
  /** When it was counted. */
  at: z.string(),
  /** Most copied first. */
  drills: z.array(z.strictObject({ id: z.string().min(1).max(128), copies: z.number().int().min(1) })).max(TOP_DRILLS),
})
export type DiscoverTopDoc = z.infer<typeof DiscoverTopDoc>

/**
 * The special tags: the five skills the starter drills train (starter.ts
 * SKILLS). They lead every tag list, Discover filters by them alone, and a
 * drill needs one to be in Discover.
 */
export const SPECIAL_TAGS = ['frame', 'locomotion', 'timing', 'musicality', 'style'] as const
export type SpecialTag = (typeof SPECIAL_TAGS)[number]
export const isSpecialTag = (t: string): t is SpecialTag => (SPECIAL_TAGS as readonly string[]).includes(t.trim().replace(/^#+/, '').toLowerCase())

/** Instructions need at least this many characters for Discover. */
export const DISCOVER_MIN_TEXT = 100

/** What a drill still needs before Discover lists it: none means it's ready. */
export type DiscoverNeed = 'tag' | 'video' | 'text'
export function discoverNeeds(item: { type: string; url?: string; text?: string; tags: readonly string[] }): DiscoverNeed[] {
  const out: DiscoverNeed[] = []
  if (!item.tags.some(isSpecialTag)) out.push('tag')
  if (item.type !== 'drill' || !item.url) out.push('video')
  if ((item.text ?? '').trim().length < DISCOVER_MIN_TEXT) out.push('text')
  return out
}

/**
 * Listed in Discover: public, the owner turned Discover on, and it has what
 * discoverNeeds asks for. Checked when Discover is read, so removing the last
 * special tag (or the video, or most of the text) takes it out straight away.
 */
export function inDiscover(item: { type: string; url?: string; text?: string; tags: readonly string[]; visibility: string; discover?: boolean }): boolean {
  return item.visibility === 'public' && item.discover === true && discoverNeeds(item).length === 0
}
