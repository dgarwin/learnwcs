// /dev/media: the practice track on its own, for checking tempo and sound.
// (Video and song players went with videos and songs.)
import { PracticeTrack } from '../../../media/PracticeTrack.tsx'

export function DevMedia() {
  return (
    <main className="screen" data-testid="screen-dev-media">
      <h1>Practice track</h1>
      <PracticeTrack bpm={92} />
    </main>
  )
}
