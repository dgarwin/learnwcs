import { useId, useState } from 'react'
import { useAccount, useChangeEmail } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

const VIA = {
  google: 'You sign in with Google.',
  email: 'You sign in with a link we email you.',
  guest: 'You haven’t saved your dancer with an email yet.',
} as const

/** /settings/email: the email you sign in with, and changing it (a link to the new address confirms it). */
export function ChangeEmail() {
  const account = useAccount()
  const change = useChangeEmail()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const field = useId()
  const a = account.data

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = email.trim()
    if (!next) return
    change.mutate(next, { onSuccess: () => setSentTo(next) })
  }

  return (
    <Screen name="settings-email" title="Email" back="/settings">
      <Status loading={account.isPending} error={account.error} />
      {a && (
        <div className="card stack" style={{ gap: 4 }}>
          <small className="muted">Your email</small>
          <b data-testid="account-email" style={{ overflowWrap: 'anywhere' }}>{a.email ?? 'None yet'}</b>
          <small className="muted">{VIA[a.via]}</small>
        </div>
      )}
      {a && a.via !== 'guest' && (
        <form className="stack" style={{ gap: 8 }} onSubmit={submit}>
          <label htmlFor={field}><b>New email</b></label>
          <input
            id={field}
            className="input"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="new-email"
          />
          <button type="submit" className="btn btn-primary btn-block" disabled={!email.trim() || change.isPending} data-testid="change-email">
            {change.isPending ? 'Sending…' : 'Send a link to confirm'}
          </button>
          <p className="muted" role="status" aria-live="polite" style={{ margin: 0, fontSize: 14 }}>
            {change.isError
              ? (change.error instanceof Error ? change.error.message : 'That didn’t work. Try again.')
              : sentTo
                ? `Check ${sentTo} and tap the link. Your email changes when you do.`
                : a.via === 'google'
                  ? 'After the change you sign in with a link to the new email.'
                  : 'We send a link to the new email. It changes when you tap it.'}
          </p>
        </form>
      )}
    </Screen>
  )
}
