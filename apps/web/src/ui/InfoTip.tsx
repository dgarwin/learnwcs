import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * An ⓘ next to a field's label: the help text, in a pop-up, instead of under
 * every field. Escape, the button or a tap outside closes it.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  const id = useId()

  const close = () => {
    setOpen(false)
    btn.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    ok.current?.focus()
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus() }
      if (e.key === 'Tab') { e.preventDefault(); ok.current?.focus() }
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  return (
    <>
      <button ref={btn} type="button" className="info-tip" aria-label={`About ${label}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span aria-hidden="true">i</span>
      </button>
      {open && createPortal(
        <div className="info-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}>
          <div className="info-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} data-testid="info-modal">
            <h2 id={`${id}-t`} className="info-modal-title">{label}</h2>
            <div id={`${id}-d`} className="info-modal-body">{children}</div>
            <button ref={ok} type="button" className="btn btn-primary btn-block" onClick={close}>Got it</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
