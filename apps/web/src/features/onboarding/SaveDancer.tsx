import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDataClient } from '../../data/context.ts'
import { useProfile } from '../../data/hooks.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { authErrorText, onboardAuth } from './auth.ts'
import '../block/block.css' // WS-LAUNCH: the privacy and terms links
import { readDraft, useDraft, writeDraft } from './draft.ts'
import { cardNudgePending } from '../home/cardNudge.ts'
import { afterSave, finishOnboarding } from './finish.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

type Phase = { kind: 'idle' } | { kind: 'busy'; what: string } | { kind: 'sent'; email: string } | { kind: 'error'; text: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * S5. Save your dancer: a name, then Google, an email link, or Not now.
 * Signing in links the anonymous account made when onboarding began; Not now
 * keeps that anonymous account, on this phone only, and Settings offers to
 * save it later (SaveProgress.tsx, same account, nothing moves). Either way
 * the handle is claimed, the profile written and the friendship made
 * (finish.ts).
 */
export function SaveDancer() {
  const [d, set] = useDraft()
  const client = useDataClient()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const inviter = useProfile(d.from ?? '')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [email, setEmail] = useState(d.email ?? '')
  const [nameError, setNameError] = useState(false)
  const linkChecked = useRef(false)
  const auth = onboardAuth()
  const friend = inviter.data
  const busy = phase.kind === 'busy'

  async function finish(method: 'google' | 'email' | 'guest') {
    setPhase({ kind: 'busy', what: 'Saving your dancer…' })
    const draft = readDraft()
    const res = await finishOnboarding(client, draft)
    if (res.returning) {
      // This account already has a dancer: it's theirs, untouched. Go to it.
      writeDraft({ email: undefined })
      qc.clear()
      await navigate('/', { replace: true })
      return
    }
    writeDraft({ savedHandle: res.handle, email: undefined })
    cardNudgePending()
    journey('account', { method, from: draft.from, via: draft.via })
    if (res.friend) journey('friend_made', { from: res.friend.handle, via: draft.via ?? 'link', created: res.friendCreated })
    await qc.invalidateQueries()
    await navigate(afterSave(draft), { replace: true })
  }

  const fail = (e: unknown) => {
    const code = (e as { code?: unknown } | null)?.code
    const text = typeof code === 'string' && code.startsWith('auth/') ? authErrorText(e) : 'We couldn’t save your dancer just now. Please try again.'
    setPhase({ kind: 'error', text })
  }

  // Back from an email sign-in link: finish signing in and saving.
  const fromLink = useEffectEvent(async () => {
    const href = window.location.href
    if (!(await auth.isEmailLink(href))) return
    const saved = readDraft().email
    if (!saved) {
      setPhase({ kind: 'error', text: 'Type the email address you used, then tap Send to finish signing in.' })
      return
    }
    setPhase({ kind: 'busy', what: 'Signing you in…' })
    try {
      await auth.completeEmailLink(saved, href)
      // Drop the one-time code from the address bar.
      window.history.replaceState(null, '', '/start/save')
      await finish('email')
    } catch (e) {
      fail(e)
    }
  })
  useEffect(() => {
    if (linkChecked.current) return
    linkChecked.current = true
    void fromLink()
  }, [])

  const nameOk = () => {
    const ok = !!readDraft().name?.trim()
    setNameError(!ok)
    return ok
  }

  // Not now: no sign-in. Everything stays on this phone until they save it in Settings.
  async function later() {
    if (!nameOk()) return
    setPhase({ kind: 'busy', what: 'Saving your dancer…' })
    try {
      await auth.ensureAnonymous()
      if (!(await auth.state()).signedIn) throw new Error('offline')
      await finish('guest')
    } catch (e) {
      fail(e)
    }
  }

  async function google() {
    if (!nameOk()) return
    journey('sign_in_started', { method: 'google' })
    setPhase({ kind: 'busy', what: 'Signing you in…' })
    try {
      await auth.google()
      await finish('google')
    } catch (e) {
      fail(e)
    }
  }

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    if (!nameOk()) return
    const to = email.trim()
    if (!EMAIL_RE.test(to)) {
      setPhase({ kind: 'error', text: 'That email address doesn’t look right.' })
      return
    }
    set({ email: to })
    journey('sign_in_started', { method: 'email' })
    setPhase({ kind: 'busy', what: 'Sending your link…' })
    try {
      const href = window.location.href
      if (await auth.isEmailLink(href)) {
        // They opened the link on a fresh page: finish with the address they typed.
        await auth.completeEmailLink(to, href)
        window.history.replaceState(null, '', '/start/save')
        await finish('email')
        return
      }
      const r = await auth.sendEmailLink(to, `${window.location.origin}/start/save`)
      if (r === 'done') await finish('email')
      else setPhase({ kind: 'sent', email: to })
    } catch (err) {
      fail(err)
    }
  }

  return (
    <main className="screen onb" data-testid="screen-start-save">
      <StepHead step={6} back="/start/studio" />
      <div className="onb-stage onb-stage-pair" style={{ height: 170 }}>
        <Sprite look={d.sprite} size={3} aria-label="Your dancer" />
        {friend && (
          <>
            <span className="onb-plus" aria-hidden="true">+</span>
            <Sprite look={friend.sprite} size={3} flip aria-label={friend.displayName} />
          </>
        )}
      </div>
      <h1>Save your dancer</h1>
      <p className="onb-lede">
        {friend
          ? `Sign in so ${friend.displayName}’s friendship and your studio are there on any phone. Or skip it: it stays on this phone (for as long as you open the app at least once a week) and you can save it later in Settings.`
          : 'Sign in so your studio is there on any phone. Or skip it: it stays on this phone (for as long as you open the app at least once a week) and you can save it later in Settings.'}
      </p>
      <label className="field">
        <span className="onb-group-label">Your dancer name</span>
        <input
          className="input"
          maxLength={40}
          autoComplete="nickname"
          value={d.name ?? ''}
          onChange={(e) => {
            set({ name: e.target.value })
            if (e.target.value.trim()) setNameError(false)
          }}
          placeholder="What friends call you"
          aria-invalid={nameError}
          aria-describedby={nameError ? 'name-error' : undefined}
        />
        {nameError && <span id="name-error" className="muted" role="alert">Pick a name first. It’s how friends find you.</span>}
      </label>
      {phase.kind === 'sent' ? (
        <div className="onb-alert onb-sent" role="status" data-testid="email-sent">
          <b>Check your email.</b> We sent a sign-in link to {phase.email}. Open it on this phone to finish.
        </div>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <button type="button" className="btn btn-block onb-signin" disabled={busy} onClick={() => void google()}>
            Continue with Google
          </button>
          <div className="onb-or">or</div>
          <form className="stack" style={{ gap: 8 }} onSubmit={(e) => void sendLink(e)} aria-label="Email me a sign-in link">
            <label htmlFor="onb-email" className="onb-group-label">Email me a sign-in link</label>
            <div className="onb-email">
              <input
                id="onb-email"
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
          <button type="button" className="btn btn-block" disabled={busy} onClick={() => void later()} data-testid="save-later">
            Not now: keep it on this phone
          </button>
        </div>
      )}
      {phase.kind === 'busy' && <p className="muted" aria-live="polite">{phase.what}</p>}
      {phase.kind === 'error' && <p className="onb-alert" role="alert">{phase.text}</p>}
      <div className="onb-spacer" />
      <p className="onb-fine">No passwords. We never post for you, and reminders stay off unless you turn them on.</p>
      {/* WS-LAUNCH: what saving means, in plain words */}
      <nav className="lx-links" aria-label="Privacy and terms" data-testid="save-legal">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </main>
  )
}
