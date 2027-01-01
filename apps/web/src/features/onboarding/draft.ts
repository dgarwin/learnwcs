// The onboarding draft (J3): what a new player picks before they have an
// account. It lives in localStorage so it survives a reload and the trip out
// to an email sign-in link and back. Nothing here is sent anywhere until the
// save step.
import { STARTER_DRILLS, type DanceExperience, type DanceMove, type DancerLevel, type Focus, type Role, type Room, type SpriteLook } from '@8bit/shared'
import { useCallback, useSyncExternalStore } from 'react'
import { PALETTES } from '../studio/look.ts'

/**
 * The one drill a new player may put in their studio from the starter studio
 * (S4). A draft saved before videos and notes were removed may still hold
 * those fields: without a title it is simply not used.
 */
export interface StarterShare {
  /** The drill's name. */
  title?: string
  /** How to do it. */
  text?: string
}

export interface Draft {
  /** The handle of whoever's link brought them in (J1). */
  from?: string
  /** A share link (its id) that brought them in: they land back on it, and it saves. */
  shared?: string
  /** How their link reached us: a scanned QR code or a tapped link. */
  via?: 'qr' | 'link'
  /** An event poster code scanned before they had a dancer (J2). */
  event?: string
  role: Role
  sprite: SpriteLook
  catchphrase: string
  room: Room
  share?: StarterShare
  /** The move visitors see them doing in their studio. */
  move?: DanceMove
  /** Social dancer, or a competitor's WSDC level (asked on the first step). */
  level?: DancerLevel
  /** "Competitor" tapped on the first step: a level must be picked before going on. */
  competitor?: boolean
  /** A social dancer's experience (first step): picks the suggested collection. */
  experience?: DanceExperience
  /** What they're here for: the page the app opens on. */
  focus?: Focus
  /** "Teach me West Coast Swing" (a step since removed). */
  learn?: boolean
  /** The starter drills picked (STARTER_DRILLS ids), added at the save step. Older drafts may hold collection ids: they're ignored. */
  starter?: readonly string[]
  /** The name on the save step. */
  name?: string
  /** The address an email sign-in link went to, needed to finish it. */
  email?: string
  /** Set once the dancer is saved: the handle it got. */
  savedHandle?: string
}

const KEY = '8bit.onboard.draft.v1'

export const DEFAULT_DRAFT: Draft = {
  role: 'both',
  sprite: {
    // Cartoon yellow to start; any tone is a tap away.
    skin: PALETTES.skin.colors[0],
    hair: PALETTES.hair.colors[1],
    hairLong: true,
    // All black to start: colours are for later, in Edit my studio.
    top: PALETTES.top.colors[5],
    bottom: PALETTES.bottom.colors[2],
    shoes: PALETTES.shoes.colors[1],
  },
  catchphrase: '',
  room: 'den',
}

let cache: Draft | undefined
const listeners = new Set<() => void>()

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readDraft(): Draft {
  if (cache) return cache
  let d: Draft = DEFAULT_DRAFT
  try {
    const raw = storage()?.getItem(KEY)
    if (raw) d = { ...DEFAULT_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) }
  } catch {
    d = DEFAULT_DRAFT
  }
  cache = d
  return d
}

export function writeDraft(patch: Partial<Draft>): Draft {
  const next = { ...readDraft(), ...patch }
  for (const k of Object.keys(patch) as (keyof Draft)[]) if (patch[k] === undefined) delete next[k]
  cache = next
  try {
    storage()?.setItem(KEY, JSON.stringify(next))
  } catch {
    // Private mode or full storage: the draft still lives for this page.
  }
  for (const l of listeners) l()
  return next
}

/** Starts over, keeping who brought them in. */
export function resetDraft(keep: Pick<Draft, 'from' | 'via' | 'event' | 'shared'> = {}): Draft {
  cache = undefined
  try {
    storage()?.removeItem(KEY)
  } catch {
    /* ignore */
  }
  return writeDraft({ ...DEFAULT_DRAFT, ...keep })
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** The draft, re-rendering on every change. */
export function useDraft(): [Draft, (patch: Partial<Draft>) => void] {
  const d = useSyncExternalStore(subscribe, readDraft, readDraft)
  const set = useCallback((patch: Partial<Draft>) => {
    writeDraft(patch)
  }, [])
  return [d, set]
}

/** For tests: forget the in-memory copy so the next read comes from storage. */
export function _resetDraftCache() {
  cache = undefined
}

const KNOWN_DRILLS = new Set(STARTER_DRILLS.map((d) => d.id))

/** The starter drills picked so far: drill ids only (an older draft held collection ids). */
export function pickedDrills(starter: readonly string[] | undefined): string[] {
  return (starter ?? []).filter((id) => KNOWN_DRILLS.has(id))
}
