import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useMe } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { prefetchStudio, saveStudio, shareStudio, shareStudioLink, studioImageUrl } from '../../share/index.ts'
import { DanceCard } from './DanceCard.tsx'

const KINDS: Record<string, { title: string; back: string }> = {
  card: { title: 'Your dance card is ready', back: '/' },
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
      {handle && !broken ? (
        <img
          src={studioImageUrl(handle, 'story')}
          width={280}
          height={498}
          style={{ display: 'block', margin: '0 auto', maxWidth: '100%', height: 'auto', borderRadius: 'var(--r-md)' }}
          alt="Your studio as a story picture"
          onError={() => setBroken(true)}
          data-testid="share-image"
        />
      ) : (
        <div className="card card-outline stack pixelated" style={{ alignItems: 'center', padding: 24 }} data-testid="share-preview">
          <Sprite look={user?.sprite} size={3} />
          <b>{user?.displayName}</b>
          {user?.catchphrase && <span className="muted">“{user.catchphrase}”</span>}
          {user && <span className="muted" style={{ fontSize: 14 }}>8bitwcs.com/u/{user.handle}</span>}
        </div>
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
