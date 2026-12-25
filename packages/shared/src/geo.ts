// Distances and geohash cells for check-ins and "Share my studio nearby",
// shared by the api and the fake client so both use the same geofence and
// neighbouring cells. Coordinates only pass through here in memory: nothing
// in this file stores or logs them. Exported as the `geo` namespace.
import * as geohash from './geohash.ts'

/** "I'm here" must be within this many metres of the venue. */
export const GEOFENCE_M = 300

const EARTH_M = 6_371_008.8
const rad = (d: number) => (d * Math.PI) / 180

/** Great-circle distance in metres (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

const B32 = '0123456789bcdefghjkmnpqrstuvwxyz'

/** The cell's bounds. */
export function bounds(hash: string): { lat: [number, number]; lng: [number, number] } {
  let lat: [number, number] = [-90, 90]
  let lng: [number, number] = [-180, 180]
  let even = true
  for (const ch of hash) {
    const v = B32.indexOf(ch)
    if (v < 0) throw new Error(`not a geohash: ${hash}`)
    for (let bit = 4; bit >= 0; bit--) {
      const on = (v >> bit) & 1
      const r = even ? lng : lat
      const mid = (r[0] + r[1]) / 2
      if (on) r[0] = mid
      else r[1] = mid
      even = !even
    }
  }
  return { lat, lng }
}

/**
 * The 8 cells around a cell, at the same precision. Longitude wraps at the
 * date line; at the poles the missing row is left out.
 */
export function neighbours(hash: string): string[] {
  const b = bounds(hash)
  const h = b.lat[1] - b.lat[0]
  const w = b.lng[1] - b.lng[0]
  const cLat = (b.lat[0] + b.lat[1]) / 2
  const cLng = (b.lng[0] + b.lng[1]) / 2
  const out: string[] = []
  for (const dy of [1, 0, -1]) {
    for (const dx of [-1, 0, 1]) {
      if (dx === 0 && dy === 0) continue
      const lat = cLat + dy * h
      if (lat > 90 || lat < -90) continue
      let lng = cLng + dx * w
      if (lng >= 180) lng -= 360
      if (lng < -180) lng += 360
      const n = geohash.encode(lat, lng, hash.length)
      if (n !== hash && !out.includes(n)) out.push(n)
    }
  }
  return out
}

/** The Local board: everyone within 100 miles. */
export const LOCAL_M = 160_934

/** A cell's centre. */
export function centre(hash: string): { lat: number; lng: number } {
  const b = bounds(hash)
  return { lat: (b.lat[0] + b.lat[1]) / 2, lng: (b.lng[0] + b.lng[1]) / 2 }
}

/** Whether two people's cells are within the Local radius (cell centre to cell centre). */
export function isLocal(a: string, b: string): boolean {
  return distanceM(centre(a), centre(b)) <= LOCAL_M
}

/**
 * Everyone's Local board: for each person with a cell, the rows of everyone
 * (them too) whose cell is within 100 miles, by the board's order. Rows only
 * for people on a board; a person with no rows nearby still gets an empty board.
 */
export function localBoards<R extends { uid: string; days28: number; displayName: string }>(
  cells: ReadonlyMap<string, string>,
  rows: readonly R[],
  sort: (rs: R[]) => R[],
  size = 100,
): Map<string, R[]> {
  const out = new Map<string, R[]>()
  const placed = rows.filter((r) => cells.has(r.uid))
  for (const [uid, cell] of cells) {
    out.set(uid, sort(placed.filter((r) => isLocal(cell, cells.get(r.uid)!))).slice(0, size))
  }
  return out
}
