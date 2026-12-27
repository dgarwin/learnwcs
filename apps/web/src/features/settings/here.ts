// Your location, given once. One "Use my location", wherever you tap it
// (Settings › Location or the Friends map), does both jobs: it sets your area
// for the Local board (a cell about 40 km wide, never the spot) and puts the
// nearest dance on your map. After that the app doesn't ask again: the map's
// "Find your local dance" card goes, and so does the Local board's prompt.
import { geohash, type LocalRes } from '@8bit/shared'
import { useDances, useFindLocalDance, useMyLocation, useSetLocation } from '../../data/hooks.ts'
import { currentPosition } from '../social/data.ts'
import { areaLabel } from './area.ts'

/** Set on this device once the nearest dance has been looked up, found or not. */
export const LOOKED_UP = 'local-dance-done'

export function markLookedUp() {
  try {
    localStorage.setItem(LOOKED_UP, '1')
  } catch {
    /* fine: the saved area also says so */
  }
}

export function lookedUp(): boolean {
  try {
    return localStorage.getItem(LOOKED_UP) === '1'
  } catch {
    return false
  }
}

/** True once you've given a location: saved for the Local board, or looked up on this device. */
export function useHasLocation(): boolean {
  const loc = useMyLocation()
  return !!loc.data || lookedUp()
}

export interface Given { label: string; local: LocalRes | null }

/** "Use my location": asks the phone once, saves the area, finds your local dance. */
export function useGiveLocation() {
  const set = useSetLocation()
  const find = useFindLocalDance()
  const dances = useDances()

  /** Saves a cell (from the phone, or a dance you picked) and finds the dance nearest it. */
  const save = async (cell: string, label: string, at: { lat: number; lng: number }): Promise<Given> => {
    await set.mutateAsync({ geohash4: cell, label })
    // The local dance is a bonus: the area is what was asked for, so a miss here isn't an error.
    const local = await find.mutateAsync(at).catch(() => null)
    markLookedUp()
    return { label, local }
  }
  const fromPhone = async (): Promise<Given> => {
    const at = await currentPosition()
    const cell = geohash.encode(at.lat, at.lng, 4)
    return save(cell, areaLabel(cell, dances.data ?? []), at)
  }
  const fromCell = (cell: string, label: string) => save(cell, label, geohash.center(cell))
  return { fromPhone, fromCell, busy: set.isPending || find.isPending }
}
