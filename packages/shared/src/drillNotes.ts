// Notes on how a drill went: one per session (keyed by its start), oldest
// first, the last 100. Writing a note for a session that has one replaces it;
// an empty one takes it away.
import type { DrillNote } from './schemas.ts'

export const NOTE_MAX = 280
export const NOTES_KEPT = 100

export function withNote(prev: readonly DrillNote[] | undefined, at: string, text: string): DrillNote[] {
  const clean = text.trim().slice(0, NOTE_MAX)
  const rest = (prev ?? []).filter((n) => n.at !== at)
  const next = clean ? [...rest, { at, text: clean }] : rest
  return next.sort((a, b) => a.at.localeCompare(b.at)).slice(-NOTES_KEPT)
}

/** The note written in the session that started at `at`, if any. */
export function noteAt(notes: readonly DrillNote[] | undefined, at: string): string | undefined {
  return notes?.find((n) => n.at === at)?.text
}
