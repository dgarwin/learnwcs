import { Room } from '@8bit/shared'
import { useNavigate } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { Studio } from '../../pixel/Studio.tsx'
import { ROOM_LABEL } from '../studio/look.ts'
import { useDraft, type StarterShare } from './draft.ts'
import { shareReady } from './helpers.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

const KINDS: { type: StarterShare['type']; label: string; hint: string }[] = [
  { type: 'video', label: 'Video', hint: 'A dance you love' },
  { type: 'song', label: 'Song', hint: 'A track that makes you move' },
  { type: 'playlist', label: 'Playlist', hint: 'Your go-to set' },
  { type: 'note', label: 'Note', hint: 'A tip, a story, anything' },
]

/** S4. Pick a room, and optionally one thing to share. Skippable. */
export function StarterStudio() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/save'
  const share = d.share
  const ready = shareReady(share)
  const half = !!share && !ready && !!(share.url?.trim() || share.text?.trim())

  return (
    <main className="screen onb" data-testid="screen-start-studio">
      <StepHead step={5} back="/start/catchphrase" />
      <h1>Your studio</h1>
      <p className="onb-lede">Where friends visit you. Pick a room to start in.</p>
      <div className="onb-group">
        <span className="onb-group-label" id="room-label">Room</span>
        <div className="onb-rooms" role="group" aria-labelledby="room-label" data-choice="Room">
          {Room.options.map((r) => (
            <button key={r} type="button" className="onb-tile" aria-pressed={d.room === r} onClick={() => set({ room: r })}>
              <Studio room={r} />
              <span className="onb-tile-name">{ROOM_LABEL[r]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="onb-group">
        <div className="onb-group-row">
          <span className="onb-group-label" id="share-label" style={{ fontSize: 17, fontWeight: 700 }}>Share one thing</span>
          <span className="muted" style={{ fontSize: 14 }}>Optional</span>
        </div>
        <div className="onb-kinds" role="group" aria-labelledby="share-label" data-choice="Share one thing">
          {KINDS.map((k) => (
            <button
              key={k.type}
              type="button"
              className="btn onb-kind"
              aria-pressed={share?.type === k.type}
              onClick={() => set({ share: share?.type === k.type ? undefined : { type: k.type } })}
            >
              <Icon name={k.type} size={24} />
              <b>{k.label}</b>
              <small>{k.hint}</small>
            </button>
          ))}
        </div>
        {share && share.type !== 'note' && (
          <label className="field">
            <span className="onb-group-label">Link to your {share.type}</span>
            <input
              className="input"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://"
              value={share.url ?? ''}
              onChange={(e) => set({ share: { type: share.type, url: e.target.value } })}
            />
          </label>
        )}
        {share?.type === 'note' && (
          <label className="field">
            <span className="onb-group-label">Your note</span>
            <textarea
              className="input"
              maxLength={2000}
              value={share.text ?? ''}
              onChange={(e) => set({ share: { type: 'note', text: e.target.value } })}
              placeholder="A tip, a story, anything"
            />
          </label>
        )}
        {half ? (
          <p className="onb-note" role="status">That link doesn’t look complete yet. It should start with https://</p>
        ) : (
          <p className="onb-note">Paste a link from YouTube, Instagram, Spotify or Apple Music. You can add more later.</p>
        )}
      </div>
      <div className="onb-spacer" />
      <div className="onb-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={half}
          onClick={() => {
            if (!ready) set({ share: undefined })
            journey('studio_set', { room: d.room, share: ready ? share!.type : 'none' })
            void navigate(next)
          }}
        >
          Next
        </button>
        <button
          type="button"
          className="btn btn-block onb-skip"
          onClick={() => {
            set({ share: undefined })
            journey('studio_skipped', { room: d.room })
            void navigate(next)
          }}
        >
          Skip sharing for now
        </button>
      </div>
    </main>
  )
}
