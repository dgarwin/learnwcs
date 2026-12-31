// Smart training's picking on the app's side: what's sent as candidates when
// you describe what you want, and Decide for me (two drills from your library
// by the spaced-practice ranking, one new one from Discover). How likely a
// drill is to be given lives in `likelihood`: change it there.
import { SMART_CANDIDATES_MAX, SMART_PICKS, skipWeight, type ItemDoc, type SmartCandidate, type SmartSource, type WithId } from '@8bit/shared'
import type { LibraryEntry } from '../../data/client.ts'
import { DAY_MS, suggestions, type Recents } from '../library/assess.ts'

export type Skips = Readonly<Record<string, number>>

/**
 * How likely a drill is to be picked: its place in the ranking (first is most
 * likely), less the more you skipped it.
 */
export function likelihood(rank: number, skips: number): number {
  return skipWeight(skips) / (rank + 1)
}

/** Draws n without putting any back, each as likely as its weight. */
export function draw<T>(xs: readonly T[], weight: (x: T, i: number) => number, n: number, rand: () => number = Math.random): T[] {
  const pool = xs.map((x, i) => ({ x, w: Math.max(0, weight(x, i)) }))
  const out: T[] = []
  while (out.length < n && pool.length > 0) {
    const total = pool.reduce((t, p) => t + p.w, 0)
    let r = rand() * total
    let at = pool.findIndex((p) => (r -= p.w) < 0)
    if (at < 0 || total === 0) at = 0
    out.push(pool[at].x)
    pool.splice(at, 1)
  }
  return out
}

/** A drill the way the picker sees it. */
export interface SmartDrill {
  id: string
  item: WithId<ItemDoc>
  tags: readonly string[]
  from: SmartSource
}

export const libraryDrills = (entries: readonly LibraryEntry[]): SmartDrill[] =>
  entries.flatMap((e) => (e.item ? [{ id: e.id, item: e.item, tags: e.tags.length ? e.tags : e.item.tags, from: 'library' as const }] : []))

/** Discover's drills you haven't saved. */
export const discoverDrills = (items: readonly WithId<ItemDoc>[], saved: ReadonlySet<string>): SmartDrill[] =>
  items.filter((it) => !saved.has(it.id)).map((it) => ({ id: it.id, item: it, tags: it.tags, from: 'discover' as const }))

export function candidates(drills: readonly SmartDrill[], rated: Recents, skips: Skips, now: Date = new Date()): SmartCandidate[] {
  return drills.slice(0, SMART_CANDIDATES_MAX).map((d) => {
    const r = rated[d.id]
    return {
      id: d.id,
      title: d.item.title.slice(0, 100),
      tags: [...new Set(d.tags.map((t) => t.slice(0, 24)))].slice(0, 10),
      from: d.from,
      skips: Math.min(skips[d.id] ?? 0, 10000),
      ...(r?.rating ? { feel: r.rating } : {}),
      ...(r ? { daysAgo: Math.max(0, Math.floor((now.getTime() - Date.parse(r.at)) / DAY_MS)) } : {}),
    }
  })
}

/**
 * Decide for me: two from your library, by the spaced-practice ranking
 * (Suggested), and one from Discover, each drawn by `likelihood`. Short on
 * either side: the other fills in, up to three.
 */
export function decideForMe(
  library: readonly LibraryEntry[], rated: Recents, discover: readonly SmartDrill[], skips: Skips,
  now: Date = new Date(), rand: () => number = Math.random,
): SmartDrill[] {
  const mine = libraryDrills(library)
  const byId = new Map(mine.map((d) => [d.id, d]))
  const ranked = suggestions(library.filter((e) => e.item), rated, now, mine.length).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
  for (const d of mine) if (!ranked.includes(d)) ranked.push(d)
  // Discover keeps its own order (top drills, then newest): first is most likely.
  const fresh = discover.filter((d) => !byId.has(d.id))
  const want = (pool: readonly SmartDrill[], n: number, not: readonly SmartDrill[] = []) =>
    draw(pool.filter((d) => !not.includes(d)), (d, i) => likelihood(i, skips[d.id] ?? 0), n, rand)
  const fromLibrary = want(ranked, Math.min(2, SMART_PICKS - Math.min(1, fresh.length)))
  const fromDiscover = want(fresh, SMART_PICKS - fromLibrary.length)
  const more = want(ranked, SMART_PICKS - fromLibrary.length - fromDiscover.length, fromLibrary)
  return [...fromLibrary, ...more, ...fromDiscover]
}
