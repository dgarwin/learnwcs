// The label Settings › Location shows for a location: the biggest town in its
// area ("Newark, NJ"), worked out here on the phone from a built-in table
// (places.txt, made by scripts/gen-places.cjs from GeoNames), so where
// someone is never goes to a geocoding service.
import { geo, geohash } from '@8bit/shared'
import type { Dance } from '../../data/client.ts'
import raw from './places.txt?raw'

/** What a location is called when we can't name it. */
export const UNNAMED = 'Your area'

let table: Map<string, string> | undefined
function places(): Map<string, string> {
  if (!table) {
    table = new Map()
    for (const line of raw.split('\n')) if (line.length > 5) table.set(line.slice(0, 4), line.slice(4))
  }
  return table
}

let regions: Intl.DisplayNames | undefined
function named(entry: string): string {
  const state = entry.lastIndexOf('|')
  if (state >= 0) return `${entry.slice(0, state)}, ${entry.slice(state + 1)}`.slice(0, 60)
  // "#FR": a country, written out ("Lyon, France").
  const at = entry.lastIndexOf('#')
  const [town, code] = [entry.slice(0, at), entry.slice(at + 1)]
  let country = code
  try {
    regions ??= new Intl.DisplayNames(['en'], { type: 'region' })
    country = regions.of(code) ?? code
  } catch {
    // No Intl.DisplayNames: the code will do.
  }
  return `${town}, ${country}`.slice(0, 60)
}

// A 4-character cell is 0.35° of longitude by 0.18° of latitude.
const DLNG = 360 / 1024
const DLAT = 180 / 1024

/** The town that names this cell, or the nearest town in a cell next to it ("Near …"). */
export function placeOf(cell: string): string | undefined {
  const t = places()
  const own = t.get(cell)
  if (own) return named(own)
  const c = geo.centre(cell)
  let best: { entry: string; m: number } | undefined
  for (const dy of [-1, 0, 1]) {
    for (const dx of [-1, 0, 1]) {
      if (!dx && !dy) continue
      const lat = c.lat + dy * DLAT
      if (lat <= -90 || lat >= 90) continue
      const lng = ((c.lng + dx * DLNG + 540) % 360) - 180
      const n = geohash.encode(lat, lng, 4)
      const entry = t.get(n)
      if (!entry) continue
      const m = geo.distanceM(c, geo.centre(n))
      if (!best || m < best.m) best = { entry, m }
    }
  }
  return best ? `Near ${named(best.entry)}`.slice(0, 60) : undefined
}

/** A town's name, else "Near Bop Night" for a dance within the Local radius, else "Your area". */
export function areaLabel(cell: string, dances: readonly Dance[]): string {
  const place = placeOf(cell)
  if (place) return place
  let best: { d: Dance; m: number } | null = null
  for (const d of dances) {
    const m = geo.distanceM(geo.centre(cell), geo.centre(d.geohash4))
    if (m <= geo.LOCAL_M && (!best || m < best.m)) best = { d, m }
  }
  return best ? `Near ${best.d.name}` : UNNAMED
}

/** What to show for a saved location: older ones saved "Your area", so name those now. */
export function shownLabel(loc: { geohash4: string; label: string }): string {
  return loc.label === UNNAMED ? placeOf(loc.geohash4) ?? UNNAMED : loc.label
}
