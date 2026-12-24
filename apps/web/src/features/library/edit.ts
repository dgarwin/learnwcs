// Editing things in your library (S19). Your own drills and circuits change in
// place. Something someone else made (a friend's drill, a coach's starter
// circuit) can't be changed under them, and the rules only let owners write
// items and circuits, so:
// - changing only your tags on it keeps it as it is and saves the tags on your
//   library entry (users/{uid}/library), as before;
// - changing anything else makes your own copy, which takes its place in your
//   library; theirs stays as it was.
import type { LibraryEntry } from '../../data/client.ts'
import { normTag } from './filter.ts'

/** Mine when I own the item or circuit (an event's things are never mine). */
export function isMine(e: LibraryEntry, meId: string | undefined): boolean {
  const owner = e.item?.owner ?? e.circuit?.owner
  return !!meId && owner?.kind === 'user' && owner.id === meId
}

/** Where Edit goes from the library; null for something no longer shared with you. */
export function editHref(e: LibraryEntry): string | null {
  if (e.circuit) return `/circuits/new?edit=${encodeURIComponent(e.circuit.id)}`
  if (e.item) return `/library/add?edit=${encodeURIComponent(e.item.id)}&back=${encodeURIComponent('/library')}`
  return null
}

/** The tags the editor starts with: the owner's on the thing, then mine on the entry, once each. */
export function startTags(ownerTags: readonly string[], entryTags: readonly string[]): string[] {
  return [...new Set([...ownerTags, ...entryTags].map(normTag).filter(Boolean))].slice(0, 10)
}

/**
 * For something that isn't mine: the tags to keep on my library entry, or
 * null when removing one of the owner's own tags means it has to be a copy
 * (I can't take a tag off their drill).
 */
export function entryTagsFor(ownerTags: readonly string[], tags: readonly string[]): string[] | null {
  const own = new Set(ownerTags.map(normTag))
  for (const t of own) if (!tags.includes(t)) return null
  return tags.filter((t) => !own.has(t))
}
