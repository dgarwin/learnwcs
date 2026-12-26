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
