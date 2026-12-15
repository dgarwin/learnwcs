import { useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useMe } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { DanceCard } from './DanceCard.tsx'

const KINDS: Record<string, { title: string; back: string }> = {
  card: { title: 'Your dance card is ready', back: '/' },
  studio: { title: 'Share your studio', back: '/' },
  circuit: { title: 'Share your circuit', back: '/library' },
  board: { title: 'Share your board', back: '/ranks' },
}

/** /share/:kind (S8, S24). The dance card is WS-ONBOARD's (DanceCard); the rest are placeholders for their owners. */
export function Share() {
  const { kind = '' } = useParams()
  const me = useMe()
  const k = KINDS[kind]
  if (!k) return <NotFound />
  if (kind === 'card') return <DanceCard name="share" back={k.back} />
  return (
    <Screen name="share" title={k.title} back={k.back}>
      <div className="card card-outline stack pixelated" style={{ alignItems: 'center', padding: 24 }} data-testid="share-preview">
        <Sprite look={me.data?.sprite} size={3} />
        <b>{me.data?.displayName}</b>
        {me.data?.catchphrase && <span className="muted">“{me.data.catchphrase}”</span>}
        {me.data && <span className="muted" style={{ fontSize: 14 }}>8bitwcs.com/u/{me.data.handle}</span>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary grow" style={{ fontSize: 16 }} disabled>Story</button>
        <button type="button" className="btn grow" disabled>Save image</button>
        <button type="button" className="btn grow" disabled>More…</button>
      </div>
    </Screen>
  )
}
