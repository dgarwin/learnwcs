// What reads as a drill. Drills are video-based now, so an old video item
// (saved before videos were folded into drills) reads as a drill again when
// its link is one we can show; songs, playlists and notes stay gone.
import type { ItemDoc } from '@8bit/shared'
import { parseVideo } from '../media/video.ts'

/** A drill as screens see it, or null for anything that isn't one. */
export function asDrill<T extends ItemDoc>(it: T | null | undefined): T | null {
  if (!it) return null
  if (it.type === 'drill') return it
  if (it.type === 'video' && parseVideo(it.url)) return { ...it, type: 'drill' }
  return null
}
