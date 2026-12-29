import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * Are you sure? A small dialog with the question, Cancel (focused first, so a
 * stray tap doesn't lose anything) and the action. Escape or a tap outside cancels.
 */
export function Confirm({ title, body, action, onConfirm, onCancel }: {
  title: string; body?: string; action: string; onConfirm: () => void; onCancel: () => void
}) {
  const id = useId()
  const cancel = useRef<HTMLButtonElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    cancel.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
      if (e.key === 'Tab') {
        // Focus stays on the two buttons.
        e.preventDefault()
        ;(document.activeElement === cancel.current ? ok : cancel).current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      back?.focus?.()
    }
  }, [onCancel])
  return createPortal(
    <div className="info-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className="info-modal" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={body ? `${id}-d` : undefined} data-testid="confirm">
        <h2 id={`${id}-t`} className="info-modal-title">{title}</h2>
        {body && <p id={`${id}-d`} className="info-modal-body">{body}</p>}
        <div className="row" style={{ gap: 8 }}>
          <button ref={cancel} type="button" className="btn grow" onClick={onCancel} data-testid="confirm-cancel">Cancel</button>
          <button ref={ok} type="button" className="btn btn-primary grow" onClick={onConfirm} data-testid="confirm-ok">{action}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
