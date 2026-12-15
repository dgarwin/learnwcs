import type { UserDoc } from '@8bit/shared'
import { useEffect, useRef } from 'react'
import { Icon } from '../../pixel/icons.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { cardLink, cardLinkText } from './shareCard.ts'
import { QrCode } from './QrCode.tsx'

/**
 * "My code": the QR code full screen, for someone across the table to scan
 * with any phone camera. Escape or Close puts it away.
 */
export function MyCode({ me, onClose }: { me: Pick<UserDoc, 'handle' | 'displayName' | 'sprite'>; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    close.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [onClose])

  return (
    <div className="mycode" role="dialog" aria-modal="true" aria-labelledby="mycode-title" data-testid="my-code">
      <div className="mycode-top">
        <button ref={close} type="button" className="btn mycode-close" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="mycode-body">
        <div className="row" style={{ gap: 10 }}>
          <Sprite look={me.sprite} size={2} />
          <h2 id="mycode-title" className="mycode-name">{me.displayName}</h2>
        </div>
        <QrCode text={cardLink(me.handle)} size={300} label={`QR code for ${cardLinkText(me.handle)}`} testid="my-code-qr" />
        <p className="mycode-hint">Point any phone camera here to add me.</p>
        <p className="muted">{cardLinkText(me.handle)}</p>
      </div>
    </div>
  )
}
