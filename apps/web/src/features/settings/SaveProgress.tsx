import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { useAccount } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { authErrorText, onboardAuth } from '../onboarding/auth.ts'
import { journey } from '../onboarding/journey.ts'

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy'; what: string }
  | { kind: 'sent'; email: string }
  | { kind: 'done'; other: boolean }
  | { kind: 'error'; text: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_KEY = '8bit.saveProgress.email'
const HERE = '/settings/save'

/**
 * /settings/save: a dancer kept only on this phone (Not now, at the end of
 * onboarding) signs in to keep it. Signing in links this same account, so
 * every drill, collection, friend and practice stays put; nothing is copied.
 */
export function SaveProgress() {
  const account = useAccount()
  const client = useDataClient()
  const qc = useQueryClient()
  const auth = onboardAuth()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [email, setEmail] = useState('')
  const linkChecked = useRef(false)
  const busy = phase.kind === 'busy'

  async function signedIn(method: 'google' | 'email', before: string | undefined) {
    qc.clear()
    const after = (await client.me())?.id
    journey('account', { method, later: true })
    // That Google account or email already had a dancer: you're now in that one.
    setPhase({ kind: 'done', other: !!before && !!after && before !== after })
  }

  const fail = (e: unknown) => setPhase({ kind: 'error', text: authErrorText(e) })

  const fromLink = useEffectEvent(async () => {
    const href = window.location.href
    if (!(await auth.isEmailLink(href))) return
    const saved = localStorage.getItem(EMAIL_KEY)
    if (!saved) {
      setPhase({ kind: 'error', text: 'Type the email address you used, then tap Send to finish.' })
      return
    }
    setPhase({ kind: 'busy', what: 'Saving your progress…' })
    try {
      const before = (await client.me())?.id
      await auth.completeEmailLink(saved, href)
      localStorage.removeItem(EMAIL_KEY)
      window.history.replaceState(null, '', HERE)
      await signedIn('email', before)
    } catch (e) {
      fail(e)
    }
  })
  useEffect(() => {
    if (linkChecked.current) return
    linkChecked.current = true
    void fromLink()
  }, [])

  async function google() {
    journey('sign_in_started', { method: 'google', later: true })
    setPhase({ kind: 'busy', what: 'Signing you in…' })
    try {
      const before = (await client.me())?.id
      await auth.google()
      await signedIn('google', before)
    } catch (e) {
      fail(e)
    }
  }

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    const to = email.trim()
    if (!EMAIL_RE.test(to)) {
      setPhase({ kind: 'error', text: 'That email address doesn’t look right.' })
      return
    }
    journey('sign_in_started', { method: 'email', later: true })
    setPhase({ kind: 'busy', what: 'Sending your link…' })
    try {
      const before = (await client.me())?.id
      const href = window.location.href
      if (await auth.isEmailLink(href)) {
        await auth.completeEmailLink(to, href)
        window.history.replaceState(null, '', HERE)
        await signedIn('email', before)
        return
      }
      localStorage.setItem(EMAIL_KEY, to)
      const r = await auth.sendEmailLink(to, `${window.location.origin}${HERE}`)
      if (r === 'done') await signedIn('email', before)
      else setPhase({ kind: 'sent', email: to })
    } catch (err) {
      fail(err)
    }
  }

  const guest = account.data?.via === 'guest'
  return (
    <Screen name="settings-save" title="Save your progress" back="/settings">
      <Status loading={account.isPending} error={account.error} />
      {phase.kind === 'done' ? (
        <div className="card stack" style={{ gap: 8 }} role="status" data-testid="save-progress-done">
          <b>{phase.other ? 'You’re signed in to the dancer you saved before.' : 'Saved. Your dancer is yours on any phone now.'}</b>
          <small className="muted">
            {phase.other
              ? 'That account already had a dancer, so you’re in that one now.'
              : 'Log in with the same Google account or email on another phone and it’s all there.'}
          </small>
          <Link to="/settings" className="btn btn-block">Done</Link>
        </div>
      ) : account.data && !guest ? (
        <p className="card" data-testid="save-progress-already">Your progress is already saved: you sign in with {account.data.email ?? 'your account'}.</p>
      ) : account.data ? (
        <>
          <p className="card" style={{ margin: 0 }}>
            Right now your dancer, drills and practice are only on this phone, and they’re deleted after 7 days without
            opening the app. Sign in to keep them for good, on any phone. Everything stays exactly as it is.
          </p>
          {phase.kind === 'sent' ? (
            <div className="card" role="status" data-testid="email-sent">
              <b>Check your email.</b> We sent a sign-in link to {phase.email}. Open it on this phone to finish.
            </div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void google()}>
                Continue with Google
              </button>
              <form className="stack" style={{ gap: 8 }} onSubmit={(e) => void sendLink(e)} aria-label="Email me a sign-in link">
                <label htmlFor="save-email"><b>Or email me a sign-in link</b></label>
                <div className="row" style={{ gap: 8 }}>
                  <input
                    id="save-email"
                    className="input grow"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button type="submit" className="btn" disabled={busy}>Send</button>
                </div>
              </form>
            </div>
          )}
          {phase.kind === 'busy' && <p className="muted" aria-live="polite">{phase.what}</p>}
          {phase.kind === 'error' && <p className="card" role="alert">{phase.text}</p>}
          <p className="muted" style={{ fontSize: 14 }}>No passwords. We never post for you.</p>
        </>
      ) : null}
    </Screen>
  )
}
