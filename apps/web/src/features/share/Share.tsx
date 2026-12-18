import './share.css'
import { useEffect } from 'react'
import { useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useMe } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'
import { prefetchStudio, studioImageUrl, studioRequest } from '../../share/index.ts'
import { ShareButtons } from '../../ui/ShareButtons.tsx'
import { SharePicture } from '../../ui/SharePicture.tsx'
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
  const handle = me.data?.handle

  useEffect(() => {
    if (kind === 'studio' && handle) void prefetchStudio(handle)
  }, [kind, handle])

  if (!k) return <NotFound />
  if (kind === 'card') return <DanceCard name="share" back={k.back} />

  return (
    <Screen name="share" title={k.title} back={k.back}>
      <SharePicture image={handle ? studioImageUrl(handle, 'story') : null} alt="Your studio as a story picture" />
      <ShareButtons request={handle ? studioRequest(handle) : null} />
    </Screen>
  )
}
