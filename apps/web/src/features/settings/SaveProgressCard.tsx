// "Save your progress": a dancer kept only on this phone (Not now, at the end
// of onboarding) is offered a sign-in to keep it. In Settings, at the top, and
// at the bottom of Train. Signed-in dancers never see it.
import { Link } from 'react-router'
import { useAccount, useMe } from '../../data/hooks.ts'
import './save-card.css'

export function SaveProgressCard({ testid = 'settings-save', className = '' }: { testid?: string; className?: string }) {
  const me = useMe()
  const account = useAccount()
  if (!me.data || account.data?.via !== 'guest') return null
  return (
    <Link to="/settings/save" className={`card list-row settings-save ${className}`.trim()} data-testid={testid}>
      <span className="grow stack" style={{ gap: 2 }}>
        <b>Save your progress</b>
        <small className="muted">Only on this phone, and gone after a week without opening the app. Sign in to keep it.</small>
      </span>
      <span aria-hidden="true">›</span>
    </Link>
  )
}
