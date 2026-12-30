import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A small dialog over the screen: a title, what's in it, and Close. Escape or a tap outside closes it. */
export function Sheet({ title, onClose, children, testid, footer }: {
  title: string; onClose: () => void; children: ReactNode; testid?: string; footer?: ReactNode
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('a, button, input')?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      back?.focus?.()
    }
  }, [onClose])
  return createPortal(
    <div className="info-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className="info-modal sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} data-testid={testid}>
        <h2 id={`${id}-t`} className="info-modal-title">{title}</h2>
        {children}
        {footer ?? <button type="button" className="btn btn-block" onClick={onClose} data-testid={testid ? `${testid}-close` : undefined}>Close</button>}
      </div>
    </div>,
    document.body,
  )
}
