import './share.css'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useItems, useMe } from '../../data/hooks.ts'
import { StudioRoom } from '../studio/StudioRoom.tsx'
import { Screen } from '../../ui/Screen.tsx'
import { prefetchStudio, studioImageUrl, studioRequest } from '../../share/index.ts'
import { ShareButtons } from '../../ui/ShareButtons.tsx'
import { DanceCard } from './DanceCard.tsx'

const KINDS: Record<string, { title: string; back: string }> = {
  card: { title: 'Your dance card', back: '/' },
  studio: { title: 'Share your studio', back: '/' },
}

/** /share/:kind (S8). The dance card is DanceCard; the studio shares the og service's studio picture and your link. */
export function Share() {
  const { kind = '' } = useParams()
  const me = useMe()
  const k = KINDS[kind]
  const [broken, setBroken] = useState(false)
  const user = me.data
  const uid = user?.id
  const handle = user?.handle
  const items = useItems({ kind: 'user', id: uid ?? '' })

  useEffect(() => {
    if (kind === 'studio' && handle) void prefetchStudio(handle)
  }, [kind, handle])

  if (!k) return <NotFound />
  if (kind === 'card') return <DanceCard name="share" back={k.back} />

  return (
    <Screen name="share" title={k.title} back={k.back}>
      {user ? (
        // Your studio as visitors see it, you doing your move.
        <div className="card card-outline stack share-studio-live" data-testid="share-preview">
          <span className="rk-card-kicker">8 BIT WCS</span>
          <b className="share-studio-name">{user.displayName}’s studio</b>
          <StudioRoom label="Your studio" room={user.studio.room} look={user.sprite} move={user.move} catchphrase={user.catchphrase} items={items.data ?? []} still />
          <span className="muted" style={{ fontSize: 14 }}>Come visit · 8bitwcs.com/u/{user.handle}</span>
          {handle && !broken && (
            <img src={studioImageUrl(handle, 'story')} alt="" hidden onError={() => setBroken(true)} data-testid="share-image" />
          )}
        </div>
      ) : (
        <div className="card card-outline" style={{ minHeight: 200 }} data-testid="share-preview" />
      )}
      <ShareButtons request={handle ? studioRequest(handle) : null} />
    </Screen>
  )
}
