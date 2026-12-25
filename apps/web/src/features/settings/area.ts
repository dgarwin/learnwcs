// The label Settings › Location shows for a location.
import { geo } from '@8bit/shared'
import type { Dance } from '../../data/client.ts'

/** "Near Bop Night" when a dance we know is within the Local radius, else "Your area". */
export function areaLabel(cell: string, dances: readonly Dance[]): string {
  let best: { d: Dance; m: number } | null = null
  for (const d of dances) {
    const m = geo.distanceM(geo.centre(cell), geo.centre(d.geohash4))
    if (m <= geo.LOCAL_M && (!best || m < best.m)) best = { d, m }
  }
  return best ? `Near ${best.d.name}` : 'Your area'
}
