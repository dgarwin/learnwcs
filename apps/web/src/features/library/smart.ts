// Which library entries are in smart drills, and what "Add to smart drills"
// adds for each (WS-TIDY). Any item can be smart, not only drills: a drill is
// smart once it's in the library, anything else once it has a drill state
// (DataClient.addToSmartDrills). A circuit is smart when every step is.
import type { LibraryEntry } from '../../data/client.ts'

/** The item ids "Add to smart drills" adds for this entry: the item, or each step of the circuit, once each. */
export function smartTargets(entry: LibraryEntry): string[] {
  if (entry.item) return [entry.item.id]
  if (entry.circuit) return [...new Set(entry.circuit.steps.map((s) => s.itemId))]
  return []
}

/** `smartIds`: the items in my smart-drill queue (dueDrills with a budget nothing fills). */
export function isSmart(entry: LibraryEntry, smartIds: ReadonlySet<string>): boolean {
  if (entry.item) return entry.item.type === 'drill' || smartIds.has(entry.item.id)
  const ids = smartTargets(entry)
  return ids.length > 0 && ids.every((id) => smartIds.has(id))
}
