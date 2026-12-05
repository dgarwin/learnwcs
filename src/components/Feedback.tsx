import { useState } from 'react'
import { session } from '../analytics/analytics'
import { useModalState } from '../analytics/setup'

// Split up so simple address-scraping bots don't pick it out of the page.
const TO = ['davidgarwin', 'gmail.com'].join('@')
const MIN = 25

/** A small "Send feedback" link that opens a form; sending opens the player's email app, filled in. */
export function Feedback({ context }: { context: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const left = MIN - text.trim().length
  useModalState('feedback', open)
  const close = () => {
    setOpen(false)
    setSent(false)
  }
  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (left > 0) return
    const body = [text.trim(), '', `Name: ${name.trim() || '(not given)'}`, `Contact: ${contact.trim() || '(not given)'}`, `Where: ${context}`, `Session: ${session}`].join('\n')
    window.location.href = `mailto:${TO}?subject=${encodeURIComponent('8 Bit WCS feedback')}&body=${encodeURIComponent(body)}`
    setSent(true)
  }
  return (
    <>
      <button className="btn ghost small feedback-btn" onClick={() => setOpen(true)}>
        Feedback 💬
      </button>
      {open && (
        <div className="menu-scrim" onClick={close}>
          <form className="feedback" onClick={(e) => e.stopPropagation()} onSubmit={send} aria-label="Send feedback">
            <div className="menu-head">
              <h2>Send feedback</h2>
              <button type="button" className="icon-btn" onClick={close} aria-label="Close">
                ✕
              </button>
            </div>
            {sent ? (
              <>
                <p>Your email app should open with your message ready. Press send there and it’s on its way. Thank you!</p>
                <p className="muted small">
                  Nothing opened? Email <a href={`mailto:${TO}`}>{TO}</a> instead.
                </p>
                <button type="button" className="btn primary" onClick={close}>
                  Back to the game
                </button>
              </>
            ) : (
              <>
                <label>
                  <span>
                    Name <small className="muted">(optional)</small>
                  </span>
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </label>
                <label>
                  <span>
                    Email or phone <small className="muted">(optional, if you’d like a reply)</small>
                  </span>
                  <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" />
                </label>
                <label>
                  <span>Your feedback</span>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} required placeholder="What worked, what didn’t, what you’d love to see…" />
                </label>
                <p className={`small ${left > 0 ? 'muted' : 'ok'}`} aria-live="polite">
                  {left > 0 ? `${left} more character${left === 1 ? '' : 's'} to go` : 'Looks good!'}
                </p>
                <button className="btn primary" disabled={left > 0}>
                  Send
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </>
  )
}
