// WS-ANALYTICS: the one-question feedback prompt, in a pop-up over the screen.
// It opens on the session-done screen (S18) from the 3rd finished training
// session, until it is answered or dismissed; after either, never again. Give
// feedback in the main menu opens the same pop-up any time. One tap answers;
// the note is optional. The answer goes to the collector as a `feedback` event.
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Sheet } from '../../ui/Sheet.tsx'
import { Icon, type IconName } from '../../pixel/icons.tsx'
import { recordFeedback } from '../../analytics/funnel.ts'
import { FEEDBACK_CHOICES, NOTE_MAX, type FeedbackChoice } from '../../analytics/events.ts'
import { closePrompt, countSession, shouldPrompt, type FeedbackStore } from './store.ts'
import './feedback.css'

const CHOICES: Record<FeedbackChoice, { label: string; icon: IconName }> = {
  sad: { label: 'Not great', icon: 'faceSad' },
  neutral: { label: 'Okay', icon: 'faceNeutral' },
  happy: { label: 'Loving it', icon: 'faceHappy' },
}

type Phase = { name: 'hidden' } | { name: 'asking'; sessions: number } | { name: 'closed' }

/**
 * `sessionKey` is the finished session's startedAt; `saved` turns true once
 * the session is stored, and only then is it counted.
 */
export function FeedbackPrompt({ store, sessionKey, saved }: { store: FeedbackStore; sessionKey: string; saved: boolean }) {
  const [phase, setPhase] = useState<Phase>({ name: 'hidden' })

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

  if (phase.name !== 'asking') return null
  return (
    <FeedbackSheet
      sessions={phase.sessions}
      onAnswered={() => void closePrompt(store, 'answered').catch(() => {})}
      onClose={(answered) => {
        setPhase({ name: 'closed' })
        if (!answered) void closePrompt(store, 'dismissed').catch(() => {})
      }}
    />
  )
}

/** The question in a pop-up: a tap for how it feels, an optional note, Send. Then thanks, and Close. */
export function FeedbackSheet({ sessions, onAnswered, onClose }: {
  sessions?: number
  onAnswered?: () => void
  /** Closed: after answering (true), or without (Not now, ✕, Escape or a tap outside). */
  onClose: (answered: boolean) => void
}) {
  const [choice, setChoice] = useState<FeedbackChoice | null>(null)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const id = useId()

  if (sent) {
    return (
      <Sheet title="Thank you" onClose={() => onClose(true)} testid="feedback-thanks">
        <p style={{ margin: 0 }} role="status">That really helps us make it better.</p>
      </Sheet>
    )
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!choice) return
    recordFeedback(choice, note, sessions)
    setSent(true)
    onAnswered?.()
  }
  return (
    <Sheet
      title="How’s WCS Trainer feeling?"
      onClose={() => onClose(false)}
      testid="feedback-prompt"
      footer={
        <div className="row feedback-actions">
          <button type="button" className="btn grow" onClick={() => onClose(false)}>Not now</button>
          <button type="submit" form={`${id}-form`} className="btn grow-2 feedback-send" disabled={!choice}>Send</button>
        </div>
      }
    >
      <form id={`${id}-form`} className="feedback" onSubmit={send} aria-label="Feedback">
        <p className="muted feedback-sub">One tap, only if you feel like it.</p>
        <div className="feedback-choices" role="group" aria-label="How it feels" data-choice="How it feels">
          {FEEDBACK_CHOICES.map((c) => (
            <button key={c} type="button" className="chip feedback-face" aria-pressed={choice === c} aria-label={CHOICES[c].label} onClick={() => setChoice(c)} data-choice-id={c}>
              <Icon name={CHOICES[c].icon} size={40} />
            </button>
          ))}
        </div>
        {choice && (
          <label className="feedback-note">
            <span>Anything else? <span className="muted">(optional)</span></span>
            <textarea className="textarea" value={note} maxLength={NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
      </form>
    </Sheet>
  )
}
