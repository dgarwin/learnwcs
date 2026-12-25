import { takeAfterLogin } from '../shared/afterLogin.ts'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { keys } from '../../data/hooks.ts'
import { Icon } from '../../ui/icons.tsx'
import { authErrorText, onboardAuth } from './auth.ts'
import '../block/block.css'
import './onboarding.css'

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy'; what: string }
  | { kind: 'sent'; email: string }
  | { kind: 'error'; text: string }
  | { kind: 'no-dancer' }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** The address a log-in link was sent to, so the link can finish on this phone. */
const EMAIL_KEY = 'wcs.login.email'

/**
 * Log in for a returning dancer: Google or an email sign-in link. If the
 * account has no dancer yet, offer to make one instead of a dead end.
 */
export function LogIn() {
  const client = useDataClient()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const auth = onboardAuth()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '')
  const linkChecked = useRef(false)
  const busy = phase.kind === 'busy'

  async function done() {
    setPhase({ kind: 'busy', what: 'Finding your dancer…' })
    localStorage.removeItem(EMAIL_KEY)
    await qc.invalidateQueries()
    const me = await qc.fetchQuery({ queryKey: keys.me(), queryFn: () => client.me() })
    if (me) await navigate(takeAfterLogin() ?? '/', { replace: true })
    else setPhase({ kind: 'no-dancer' })
  }

  const fail = (e: unknown) => setPhase({ kind: 'error', text: authErrorText(e) })

  // Back from an email sign-in link: finish signing in.
  const fromLink = useEffectEvent(async () => {
    const href = window.location.href
    if (!(await auth.isEmailLink(href))) return
    const saved = localStorage.getItem(EMAIL_KEY)
    if (!saved) {
      setPhase({ kind: 'error', text: 'Type the email address you used, then tap Send to finish logging in.' })
      return
    }
    setPhase({ kind: 'busy', what: 'Logging you in…' })
    try {
      await auth.completeEmailLink(saved, href)
      window.history.replaceState(null, '', '/login')
      await done()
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
    setPhase({ kind: 'busy', what: 'Logging you in…' })
    try {
      await auth.google()
      await done()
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
    localStorage.setItem(EMAIL_KEY, to)
    setPhase({ kind: 'busy', what: 'Sending your link…' })
    try {
      const href = window.location.href
      if (await auth.isEmailLink(href)) {
        // They opened the link on a fresh page: finish with the address they typed.
        await auth.completeEmailLink(to, href)
        window.history.replaceState(null, '', '/login')
        await done()
        return
      }
      const r = await auth.sendEmailLink(to, `${window.location.origin}/login`)
      if (r === 'done') await done()
      else setPhase({ kind: 'sent', email: to })
    } catch (err) {
      fail(err)
    }
  }

  return (
    <main className="screen onb" data-testid="screen-login">
      <div className="screen-head">
        <Link to="/" className="back" aria-label="Back">
          <Icon name="back" size={20} />
        </Link>
        <h1 className="grow">Welcome back</h1>
      </div>
      <p className="onb-lede">Log in to find your dancer, your studio and your friends.</p>
      {phase.kind === 'no-dancer' ? (
        <div className="stack" style={{ gap: 12 }} data-testid="login-no-dancer">
          <p className="onb-alert" role="status">You’re signed in, but this account doesn’t have a dancer yet.</p>
          <Link to="/start" className="btn btn-primary btn-block">Make my dancer</Link>
        </div>
      ) : phase.kind === 'sent' ? (
        <div className="onb-alert onb-sent" role="status" data-testid="email-sent">
          <b>Check your email.</b> We sent a log-in link to {phase.email}. Open it on this phone to finish.
        </div>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <button type="button" className="btn btn-block onb-signin" disabled={busy} onClick={() => void google()}>
            Continue with Google
          </button>
          <div className="onb-or">or</div>
          <form className="stack" style={{ gap: 8 }} onSubmit={(e) => void sendLink(e)} aria-label="Email me a log-in link">
            <label htmlFor="login-email" className="onb-group-label">Email me a log-in link</label>
            <div className="onb-email">
              <input
                id="login-email"
                className="input"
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
      {phase.kind === 'error' && <p className="onb-alert" role="alert">{phase.text}</p>}
      <div className="onb-spacer" />
      <p className="onb-fine">New here? <Link to="/start">Make a dancer</Link> — it takes about a minute.</p>
      <nav className="lx-links" aria-label="Privacy and terms">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
