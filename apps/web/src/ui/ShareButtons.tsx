import { useState } from 'react'
import { Icon } from '../pixel/icons.tsx'
import { SHARE_OUTCOME_TEXT, savePicture, sharePicture, type ShareOutcome, type ShareRequest } from '../share/index.ts'

/**
 * Share and Save image, at the bottom of every share screen (dance card,
 * studio, boards, my practice), with one line saying how it went. Both go
 * through sharePicture / savePicture, so every screen shares the same way.
 */
export function ShareButtons({ request, onOutcome }: {
  /** What to share; null while it loads (the buttons wait). */
  request: ShareRequest | null
  /** Told how each tap went (analytics). */
  onOutcome?: (outcome: ShareOutcome, how: 'share' | 'save') => void
}) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (how: 'share' | 'save') => {
    if (!request) return
    setBusy(true)
    setOutcome(null)
    try {
      const out = await (how === 'share' ? sharePicture(request) : savePicture(request))
      setOutcome(out)
      onOutcome?.(out, how)
    } catch {
      setOutcome('failed')
    } finally {
      setBusy(false)
    }
  }
  const off = !request || busy
  return (
    <>
      <p className="muted share-outcome" role="status" aria-live="polite" data-testid="share-outcome">{outcome ? SHARE_OUTCOME_TEXT[outcome] : ''}</p>
      <div className="row share-buttons">
        <button type="button" className="btn btn-primary grow share-sheet" disabled={off} onClick={() => void run('share')} data-testid="share-sheet">
          <Icon name="share" size={18} />
          Share
        </button>
        <button type="button" className="btn grow" disabled={off} onClick={() => void run('save')} data-testid="share-save">Save image</button>
      </div>
    </>
  )
}
