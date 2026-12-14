// /dev/media: one MediaPlayer per provider and item kind, plus the practice
// track. e2e/media.spec.ts drives it.
import type { ItemDoc } from '@8bit/shared'
import { MediaPlayer } from '../../../media/MediaPlayer.tsx'
import { PracticeTrack } from '../../../media/PracticeTrack.tsx'
import { Screen } from '../../../ui/Screen.tsx'

const base: Pick<ItemDoc, 'owner' | 'tags' | 'inStudio' | 'visibility' | 'createdAt'> = { owner: { kind: 'user', id: 'u_maya' }, tags: [], inStudio: true, visibility: 'friends', createdAt: '2026-12-14T12:00:00.000Z' }

const DEV_ITEMS: { id: string; label: string; item: ItemDoc }[] = [
  { id: 'youtube', label: 'YouTube video', item: { ...base, type: 'video', provider: 'youtube', url: 'https://www.youtube.com/watch?v=aB3dE5fG7hJ', title: 'Sugar push basics' } },
  { id: 'youtube-short', label: 'YouTube short', item: { ...base, type: 'video', provider: 'youtube', url: 'https://youtube.com/shorts/Zx9_Yw8-Vu7', title: 'Anchor step in 30 seconds' } },
  { id: 'spotify-track', label: 'Spotify track', item: { ...base, type: 'song', provider: 'spotify', url: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', title: 'Blues Walk' } },
  { id: 'spotify-playlist', label: 'Spotify playlist', item: { ...base, type: 'playlist', provider: 'spotify', url: 'https://open.spotify.com/playlist/5pRaCt1ceWcsPlAyL1st90', title: 'WCS Practice 90-100 BPM' } },
  { id: 'apple', label: 'Apple Music song', item: { ...base, type: 'song', provider: 'apple', url: 'https://music.apple.com/us/song/blues-walk/1440818839', title: 'Blues Walk' } },
  { id: 'instagram', label: 'Instagram post', item: { ...base, type: 'video', provider: 'instagram', url: 'https://www.instagram.com/p/C0d3Ab12xyz/', title: 'Friday night practice at Bop Night' } },
  { id: 'note', label: 'Note', item: { ...base, type: 'note', title: 'Anchor, then stretch', text: 'Settle into the anchor before you stretch.\nLet the connection lead the next pattern.' } },
  { id: 'drill', label: 'Drill', item: { ...base, type: 'drill', title: 'Triple-step ladder', text: 'Triples on the spot, then travelling, then with a turn. Keep the rolling count.', durationSec: 90 } },
]

export function DevMedia() {
  return (
    <Screen name="dev-media" title="Media players">
      {DEV_ITEMS.map(({ id, label, item }) => (
        <section key={id} className="stack" data-testid={`dev-media-${id}`} aria-label={label}>
          <h2 className="label">{label}</h2>
          <MediaPlayer item={item} />
        </section>
      ))}
      <section className="stack" aria-label="Practice track">
        <h2 className="label">Practice track</h2>
        <PracticeTrack bpm={92} />
      </section>
    </Screen>
  )
}
