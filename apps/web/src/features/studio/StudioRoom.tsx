import type { CircuitDoc, ItemDoc, Room, SpriteLook, WithId, DanceMove } from '@8bit/shared'
import { Link, useNavigate } from 'react-router'
import { useLibrary, useRemoveFromLibrary, useSaveToLibrary } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Studio } from '../../pixel/Studio.tsx'
import { humanDuration, itemHref, itemMeta } from '../content/format.ts'
import { byNewest, slotHref, studioFill } from './slots.ts'
import { SHARE_POSE } from '../../pixel/sharePose.ts'
import './studio.css'

export interface StudioRoomProps {
  /** Accessible name, e.g. "Maya’s studio". */
  label: string
  room: Room
  look?: SpriteLook
  /** The owner's dance move. */
  move?: DanceMove
  catchphrase?: string
  items: readonly WithId<ItemDoc>[]
  /** Their circuits: the newest published one goes on the board. */
  circuits?: readonly WithId<CircuitDoc>[]
  /** Makes the whole room one link (Home: tap your studio to open it). */
  href?: string
  /** Hold the share pose (dancing, facing front) instead of playing the move: the same dancer the shared picture shows. */
  still?: boolean
}

/**
 * The owner's pixel room (S6): their sprite dancing, their catchphrase in a
 * speech bubble, their newest drill on the mat and their newest circuit on the
 * board. That's all a studio shows. Tapping one opens it.
 */
export function StudioRoom({ label, room, look, move, catchphrase, items, circuits = [], href, still }: StudioRoomProps) {
  const navigate = useNavigate()
  const fill = studioFill(items, circuits)
  return (
    <div className="studio-frame" data-testid="studio-room" data-room={room}>
      <Studio
        room={room}
        look={look}
        owner={still && look ? SHARE_POSE(look, move) : undefined}
        move={move}
        items={fill.items}
        aria-label={label}
        onItemTap={(slot) => {
          const id = fill.ids[slot]
          if (href) void navigate(href)
          else if (id) void navigate(slotHref(slot, id))
        }}
      />
      {href && <Link to={href} className="studio-frame-link" aria-label={`Open ${label.toLowerCase()}`} data-testid="studio-room-link" />}
      {catchphrase && (
        <p className="studio-bubble" data-testid="studio-bubble">
          <span className="sr-only">Catchphrase: </span>
          {catchphrase}
        </p>
      )}
    </div>
  )
}

/** Everything an owner shares that you can see: their drills (newest first), then their published circuits. */
export function StudioContents({ items, circuits, mine, empty, addHref }: {
  items: readonly WithId<ItemDoc>[]
  circuits: readonly WithId<CircuitDoc>[]
  mine: boolean
  empty: string
  /** Shows a + button by the heading that goes here (your own studio). */
  addHref?: string
}) {
  const shown = mine ? circuits : circuits.filter((c) => c.published)
  // Drills only: videos, songs and notes saved before they were removed don't show.
  const drills = items.filter((it) => it.type === 'drill')
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Drills</h2>
        {addHref && (
          <Link to={addHref} className="btn studio-add" aria-label="Add a drill" data-testid="studio-add">
            <span aria-hidden="true">+</span>
          </Link>
        )}
      </div>
      <ul className="list" data-testid="studio-items">
        {[...drills].sort(byNewest).map((it) => (
          <li key={it.id}>
            <Link to={itemHref(it.id)} className="list-row">
              <span className="studio-row-icon"><Icon name="drill" size={24} /></span>
              <span className="stack grow" style={{ gap: 0 }}>
                <b className="studio-row-title">{it.title}</b>
                <span className="muted studio-row-meta">
                  {itemMeta(it)}
                  {mine && !it.inStudio ? ' · not in the room' : ''}
                  {mine && it.visibility === 'public' ? ' · public' : ''}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {drills.length === 0 && <li className="list-row muted">{empty}</li>}
      </ul>
      {shown.length > 0 && <CircuitList circuits={shown} />}
    </>
  )
}

function CircuitList({ circuits }: { circuits: readonly WithId<CircuitDoc>[] }) {
  const library = useLibrary()
  const save = useSaveToLibrary()
  const remove = useRemoveFromLibrary()
  const saved = new Set(library.data?.map((l) => l.id))
  return (
    <>
      <h2>Collections</h2>
      <ul className="list" data-testid="studio-circuits">
        {[...circuits].sort(byNewest).map((c) => {
          const isSaved = saved.has(c.id)
          const busy = (save.isPending && save.variables?.id === c.id) || (remove.isPending && remove.variables === c.id)
          return (
            <li key={c.id} className="list-row">
              <span className="studio-row-icon"><Icon name="train" size={24} /></span>
              <Link to={slotHref('circuit', c.id)} className="stack grow studio-circuit-link" style={{ gap: 0 }}>
                <b className="studio-row-title">{c.name}</b>
                <span className="muted studio-row-meta">
                  {c.steps.length} {c.steps.length === 1 ? 'drill' : 'drills'} · {humanDuration(c.totalSec)}
                  {!c.published ? ' · draft' : ''}
                </span>
              </Link>
              <button
                type="button"
                className="btn"
                aria-pressed={isSaved}
                aria-label={isSaved ? `${c.name}: saved to your library` : `Save ${c.name} to your library`}
                disabled={busy || library.isPending}
                onClick={() => (isSaved ? remove.mutate(c.id) : save.mutate({ kind: 'circuit', id: c.id }))}
              >
                {isSaved ? 'Saved' : 'Save'}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
