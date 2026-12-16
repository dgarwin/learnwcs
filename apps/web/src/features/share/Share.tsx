import './share.css'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useItems, useMe } from '../../data/hooks.ts'
import { StudioRoom } from '../studio/StudioRoom.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { prefetchStudio, saveStudio, shareStudio, shareStudioLink, studioImageUrl } from '../../share/index.ts'
import { DanceCard } from './DanceCard.tsx'

const KINDS: Record<string, { title: string; back: string }> = {
  card: { title: 'Your dance card', back: '/' },
  studio: { title: 'Share your studio', back: '/' },
}

type Outcome = 'shared' | 'shared-link' | 'downloaded' | 'copied' | 'cancelled' | 'failed'
const OUTCOME_TEXT: Record<Outcome, string> = {
  shared: 'Shared.',
  'shared-link': 'Link shared.',
  downloaded: 'Saved. Look in your photos or downloads.',
  copied: 'Link copied. Paste it anywhere.',
  cancelled: '',
  failed: 'We couldn’t share just now. Please try again.',
}

/** /share/:kind (S8). The dance card is DanceCard; the studio shares the og service's studio picture and your link. */
export function Share() {
  const { kind = '' } = useParams()
  const me = useMe()
  const k = KINDS[kind]
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [broken, setBroken] = useState(false)
  const user = me.data
  const uid = user?.id
  const handle = user?.handle
  const items = useItems({ kind: 'user', id: uid ?? '' })

  useEffect(() => {
    if (kind === 'studio' && uid && handle) void prefetchStudio(uid, handle)
  }, [kind, uid, handle])

  if (!k) return <NotFound />
  if (kind === 'card') return <DanceCard name="share" back={k.back} />

  const run = async (fn: (uid: string, handle: string) => Promise<Outcome>) => {
    if (!uid || !handle) return
    setBusy(true)
    setOutcome(null)
    try {
      setOutcome(await fn(uid, handle))
    } catch {
      setOutcome('failed')
    } finally {
      setBusy(false)
    }
  }
  const ready = !!user && !busy

  return (
    <Screen name="share" title={k.title} back={k.back}>
      {user ? (
        // Your studio as visitors see it, you doing your move.
        <div className="card card-outline stack share-studio-live" data-testid="share-preview">
          <span className="rk-card-kicker">8 BIT WCS</span>
          <b className="share-studio-name">{user.displayName}’s studio</b>
          <StudioRoom label="Your studio" room={user.studio.room} look={user.sprite} move={user.move} catchphrase={user.catchphrase} items={items.data ?? []} />
          <span className="muted" style={{ fontSize: 14 }}>Come visit · 8bitwcs.com/u/{user.handle}</span>
          {handle && !broken && (
            <img src={studioImageUrl(handle, 'story')} alt="" hidden onError={() => setBroken(true)} data-testid="share-image" />
          )}
        </div>
      ) : (
        <div className="card card-outline" style={{ minHeight: 200 }} data-testid="share-preview" />
      )}
      <p className="muted" role="status" aria-live="polite" data-testid="share-outcome">{outcome ? OUTCOME_TEXT[outcome] : ''}</p>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary grow" style={{ fontSize: 16 }} disabled={!ready} onClick={() => void run(shareStudio)} data-testid="share-story">Story</button>
        <button type="button" className="btn grow" disabled={!ready} onClick={() => void run(saveStudio)} data-testid="share-save">Save image</button>
        <button type="button" className="btn grow" disabled={!ready} onClick={() => void run(shareStudioLink)} data-testid="share-more">More…</button>
      </div>
    </Screen>
  )
}
