// WS-ANALYTICS: the one-question feedback prompt. It shows on the session-done
// screen (S18) from the 3rd finished training session, until it is answered
// or dismissed; after either, never again. One tap answers; the note is
// optional. The answer goes to the collector as a `feedback` event.
import { useEffect, useId, useState, type FormEvent } from 'react'
import { recordFeedback } from '../../analytics/funnel.ts'
import { FEEDBACK_CHOICES, NOTE_MAX, type FeedbackChoice } from '../../analytics/events.ts'
import { closePrompt, countSession, shouldPrompt, type FeedbackStore } from './store.ts'
import './feedback.css'

const CHOICE_LABELS: Record<FeedbackChoice, string> = {
  loving_it: 'Loving it',
  pretty_good: 'Pretty good',
  finding_my_feet: 'Finding my feet',
  not_for_me_yet: 'Not for me yet',
}

type Phase = { name: 'hidden' } | { name: 'asking'; sessions: number } | { name: 'thanks' } | { name: 'closed' }

/**
 * `sessionKey` is the finished session's startedAt; `saved` turns true once
 * the session is stored, and only then is it counted.
 */
export function FeedbackPrompt({ store, sessionKey, saved }: { store: FeedbackStore; sessionKey: string; saved: boolean }) {
  const [phase, setPhase] = useState<Phase>({ name: 'hidden' })
  const [choice, setChoice] = useState<FeedbackChoice | null>(null)
  const [note, setNote] = useState('')
  const id = useId()

  useEffect(() => {
    if (!saved) return
    let live = true
    countSession(store, sessionKey).then(
      (s) => {
        if (live && shouldPrompt(s)) setPhase((p) => (p.name === 'hidden' ? { name: 'asking', sessions: s.sessions } : p))
      },
      () => {},
    )
    return () => {
      live = false
    }
  }, [store, sessionKey, saved])

  if (phase.name === 'hidden' || phase.name === 'closed') return null
  if (phase.name === 'thanks') {
    return (
      <p className="card feedback-thanks" role="status" data-testid="feedback-thanks">
        Thank you. That really helps us make it cozier.
      </p>
    )
  }

  const dismiss = () => {
    setPhase({ name: 'closed' })
    void closePrompt(store, 'dismissed').catch(() => {})
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!choice) return
    recordFeedback(choice, note, phase.sessions)
    setPhase({ name: 'thanks' })
    void closePrompt(store, 'answered').catch(() => {})
  }

  return (
    <form className="card card-outline feedback" aria-labelledby={`${id}-q`} onSubmit={send} data-testid="feedback-prompt">
      <div className="feedback-head">
        <h2 id={`${id}-q`}>How’s WCS Trainer feeling?</h2>
        <button type="button" className="btn feedback-close" aria-label="Close, not now" onClick={dismiss}>✕</button>
      </div>
      <p className="muted feedback-sub">One tap, only if you feel like it.</p>
      <div className="feedback-choices" role="group" aria-label="How it feels" data-choice="How it feels">
        {FEEDBACK_CHOICES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={choice === c} onClick={() => setChoice(c)}>
            {CHOICE_LABELS[c]}
          </button>
        ))}
      </div>
      {choice && (
        <label className="feedback-note">
          <span>Anything else? <span className="muted">(optional)</span></span>
          <textarea className="textarea" value={note} maxLength={NOTE_MAX} rows={2} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      <div className="row feedback-actions">
        <button type="button" className="btn grow" onClick={dismiss}>Not now</button>
        <button type="submit" className="btn grow-2 feedback-send" disabled={!choice}>Send</button>
      </div>
    </form>
  )
}
