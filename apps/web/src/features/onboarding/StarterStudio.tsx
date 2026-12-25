import { Room } from '@8bit/shared'
import { useNavigate } from 'react-router'
import { Studio } from '../../pixel/Studio.tsx'
import { ROOM_LABEL } from '../studio/look.ts'
import { useDraft } from './draft.ts'
import { shareReady } from './helpers.ts'
import { journey } from './journey.ts'
import { StepHead } from './parts.tsx'

/** S4. Pick a room, and optionally one drill for the mat. Skippable. */
export function StarterStudio() {
  const [d, set] = useDraft()
  const navigate = useNavigate()
  const next = '/start/save'
  const share = d.share
  const ready = shareReady(share)
  // How-to words with no name yet: ask for the name before going on.
  const half = !ready && !!share?.text?.trim()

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
          <span className="onb-group-label" id="share-label" style={{ fontSize: 17, fontWeight: 700 }}>Put a drill on the mat</span>
          <span className="muted" style={{ fontSize: 14 }}>Optional</span>
        </div>
        <label className="field">
          <span className="onb-group-label">Drill name</span>
          <input
            className="input"
            maxLength={100}
            placeholder="Anchor triples"
            value={share?.title ?? ''}
            onChange={(e) => set({ share: { ...share, title: e.target.value } })}
          />
        </label>
        <label className="field">
          <span className="onb-group-label">How to do it</span>
          <textarea
            className="input"
            maxLength={2000}
            value={share?.text ?? ''}
            onChange={(e) => set({ share: { ...share, text: e.target.value } })}
            placeholder="Triple in place on 5 and 6, weight back"
          />
        </label>
        {half ? (
          <p className="onb-note" role="status">Give your drill a name first.</p>
        ) : (
          <p className="onb-note">Friends who visit can try it. You can add more drills and collections later.</p>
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
            journey('studio_set', { room: d.room, share: ready ? 'drill' : 'none' })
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
          Skip the drill for now
        </button>
      </div>
    </main>
  )
}
