// The tutorial collection (packages/shared starter.ts, TUTORIAL_CIRCUIT): one
// drill, a video of Smart practice, in every new dancer's library. Until
// they've practiced it, Train first welcomes them (once, TutorialWelcome),
// then Smart practice glows; on it, tips pop up one after another
// (TutorialTips) as each step glows, and the tutorial drill is what fits. In
// the player its Complete glows; at the end, the difficulty buttons glow
// until it's marked.
import { useState } from 'react'
import { TUTORIAL_CIRCUIT, tutorialCircuit } from '@8bit/shared'
import { useLibrary, useMe, useMySessions } from '../../data/hooks.ts'

/** The tutorial's drills. */
export const TUTORIAL_DRILLS: ReadonlySet<string> = new Set(tutorialCircuit().steps.map((s) => s.itemId))

/** True while the tutorial is in your library and no session of yours has done any of it. */
export function useTutorialPending(): boolean {
  const library = useLibrary()
  const sessions = useMySessions()
  if (!library.data || !sessions.data) return false
  if (!library.data.some((e) => e.id === TUTORIAL_CIRCUIT)) return false
  return !sessions.data.some((s) => s.items.some((id) => TUTORIAL_DRILLS.has(id)))
}

/** In the player, what glows on the tutorial drill: Start, then Complete. */
export function tutorialGlow(itemId: string): { done: boolean; camera: boolean } {
  // Start first (Complete shows once you've started), then Complete.
  const t = TUTORIAL_DRILLS.has(itemId)
  return { done: t, camera: t }
}

const seenKey = (uid: string) => `wcs.tutorialWelcome.${uid}`

/** The welcome, once per dancer on this device: shown until they tap Let's go. */
export function useTutorialWelcome(pending: boolean): { open: boolean; close: () => void } {
  const me = useMe()
  const uid = me.data?.id
  const [closed, setClosed] = useState(false)
  let seen = closed
  if (!seen && uid) {
    try { seen = localStorage.getItem(seenKey(uid)) === '1' } catch { seen = false }
  }
  return {
    open: pending && !!uid && !seen,
    close: () => {
      setClosed(true)
      if (uid) try { localStorage.setItem(seenKey(uid), '1') } catch { /* private mode: shown again next time */ }
    },
  }
}
