// "Save your progress": a dancer kept only on this phone (Not now, at the end
// of onboarding) is offered a sign-in to keep it. In Settings, at the top, and
// at the bottom of Train. Signed-in dancers never see it. Plain at first; from
// 48 hours after the dancer was made, outlined in gold.
import { useState } from 'react'
import { Link } from 'react-router'
import { useAccount, useMe } from '../../data/hooks.ts'
import './save-card.css'

/** How old a guest's dancer is before the card is outlined. */
const URGENT_AFTER_MS = 48 * 60 * 60 * 1000

export function SaveProgressCard({ testid = 'settings-save', className = '' }: { testid?: string; className?: string }) {
  const me = useMe()
  const account = useAccount()
  // When the screen opened: right enough for an age in days.
  const [now] = useState(() => Date.now())
  if (!me.data || account.data?.via !== 'guest') return null
  const urgent = now - Date.parse(me.data.createdAt) >= URGENT_AFTER_MS
  return (
    <Link to="/settings/save" className={`card list-row settings-save${urgent ? ' is-urgent' : ''} ${className}`.trim()} data-testid={testid} data-urgent={urgent || undefined}>
      <span className="grow stack" style={{ gap: 2 }}>
        <b>Save your progress</b>
        <small className="muted">Only on this phone, and gone after a week without opening the app. Sign in to keep it.</small>
      </span>
      <span aria-hidden="true">›</span>
    </Link>
  )
}
