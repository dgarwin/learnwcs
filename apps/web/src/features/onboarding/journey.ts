// Journey events (PLAN.md "Measuring"): link opened → character made →
// account → first visit → first share → first scan given or received. They go
// through the existing analytics (src/analytics) as `journey.<step>` notes;
// WS-ANALYTICS sends them on to the collector and builds the funnels. Notes,
// not actions, so the replay tool never tries to re-enact them.
import { note } from '../../analytics/analytics.ts'

export type JourneyStep =
  | 'link_opened'
  | 'onboard_started'
  | 'character_made'
  | 'move_picked'
  | 'learn_yes'
  | 'learn_no'
  | 'catchphrase_set'
  | 'catchphrase_skipped'
  | 'studio_set'
  | 'studio_skipped'
  | 'sign_in_started'
  | 'account'
  | 'friend_made'
  | 'first_visit'
  | 'first_content'
  | 'tour_skipped'
  | 'card_shown'
  | 'share'
  | 'my_code_shown'
  | 'scan_opened'
  | 'scan_received'

/** No free text ever goes in: only ids, handles of the inviter, kinds and counts. */
export type JourneyProps = Record<string, string | number | boolean | undefined>

const ONCE_KEY = '8bit.journey.once'
const sent = new Set<string>()

function seen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(ONCE_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Records one journey step. */
export function journey(step: JourneyStep, props?: JourneyProps) {
  const clean = props ? Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) : undefined
  note(`journey.${step}`, clean)
}

/**
 * Records a step only the first time it happens on this device (first share,
 * first visit): funnels count people, not taps.
 */
export function journeyOnce(step: JourneyStep, props?: JourneyProps) {
  if (sent.has(step)) return
  sent.add(step)
  const all = seen()
  if (all.has(step)) return
  all.add(step)
  try {
    localStorage.setItem(ONCE_KEY, JSON.stringify([...all]))
  } catch {
    /* still sent once for this page */
  }
  journey(step, props)
}
