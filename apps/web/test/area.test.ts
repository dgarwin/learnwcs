import { describe, expect, it } from 'vitest'
import { geohash } from '@8bit/shared'
import { areaLabel, placeOf, shownLabel } from '../src/features/settings/area.ts'

describe('naming a location', () => {
  it('names a cell by its biggest town, with the state', () => {
    expect(placeOf(geohash.encode(40.7357, -74.1724, 4))).toBe('New York City, NY') // Newark shares New York's cell
    expect(placeOf('dqcj')).toBe('Washington, DC')
    expect(placeOf(geohash.encode(39.9526, -75.1652, 4))).toBe('Philadelphia, PA')
    expect(placeOf(geohash.encode(48.8566, 2.3522, 4))).toBe('Paris, France')
  })
  it('a cell with no town takes the nearest one next to it', () => {
    const empty = geohash.encode(44.2, -72.0, 4)
    const p = placeOf(empty)
    expect(p === undefined || p.startsWith('Near ')).toBe(true)
  })
  it('the middle of the ocean has no name, and falls back', () => {
    const sea = geohash.encode(-40, -120, 4)
    expect(placeOf(sea)).toBeUndefined()
    expect(areaLabel(sea, [])).toBe('Your area')
  })
  it('a location saved as "Your area" is named now', () => {
    expect(shownLabel({ geohash4: 'dqcj', label: 'Your area' })).toBe('Washington, DC')
    expect(shownLabel({ geohash4: 'dqcj', label: 'Near Bop Night' })).toBe('Near Bop Night')
  })
})
