// The tutorial collection (packages/shared starter.ts, TUTORIAL_CIRCUIT):
// every new dancer has it in their library. Until they've practiced any of
// its drills, Train says to tap Start practice, and the button and the
// tutorial glow.
import { TUTORIAL_CIRCUIT, tutorialCircuit } from '@8bit/shared'
import { useLibrary, useMySessions } from '../../data/hooks.ts'

const DRILLS = new Set(tutorialCircuit().steps.map((s) => s.itemId))

/** True while the tutorial is in your library and no session of yours has done any of it. */
export function useTutorialPending(): boolean {
  const library = useLibrary()
  const sessions = useMySessions()
  if (!library.data || !sessions.data) return false
  if (!library.data.some((e) => e.id === TUTORIAL_CIRCUIT)) return false
  return !sessions.data.some((s) => s.items.some((id) => DRILLS.has(id)))
}
