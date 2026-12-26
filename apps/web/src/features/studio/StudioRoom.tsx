import type { CircuitDoc, ItemDoc, Room, SpriteLook, WithId, DanceMove } from '@8bit/shared'
import { Link } from 'react-router'
import { useLibrary, useRemoveFromLibrary, useSaveToLibrary } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Studio } from '../../pixel/Studio.tsx'
import { itemHref, itemMeta } from '../content/format.ts'
import { byNewest, entryHref, shelfAwards, studioShelf } from './slots.ts'
import { isPublicCircuit, isPublicItem } from '../content/publicity.ts'
import { plural } from '../ranks/progress.ts'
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
  /** Their collections: the public ones stand on the shelf as books. */
  circuits?: readonly WithId<CircuitDoc>[]
  /** Makes the whole room one link (Home: tap your studio to open it). */
  href?: string
  /** Hold the share pose (dancing, facing front) instead of playing the move: the same dancer the shared picture shows. */
  still?: boolean
}

/**
 * The owner's pixel room (S6): their sprite dancing, their catchphrase in a
 * speech bubble, and a shelf on the back wall with an award for everything
 * they made public: a book for each collection, a drill for each drill. The
 * list under the room opens them.
 */
export function StudioRoom({ label, room, look, move, catchphrase, items, circuits = [], href, still }: StudioRoomProps) {
  const shelf = studioShelf(items, circuits)
  const books = shelf.filter((s) => s.award === 'book').length
  const drills = shelf.length - books
  return (
    <div className="studio-frame" data-testid="studio-room" data-room={room}>
      <Studio
        room={room}
        look={look}
        owner={still && look ? SHARE_POSE(look, move) : undefined}
        move={move}
        shelf={shelfAwards(shelf)}
        aria-label={label}
      />
      <span className="sr-only" data-testid="studio-shelf">
        {shelf.length ? `On the shelf: ${[books && plural(books, 'collection'), drills && plural(drills, 'drill')].filter(Boolean).join(' and ')}` : 'The shelf is empty'}
      </span>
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

/**
 * What's in a studio, as a list: collections first, then drills, newest
 * first. Others see what's public; you see all of yours, private ones marked.
 */
export function StudioContents({ items, circuits, mine, empty, addHref }: {
  items: readonly WithId<ItemDoc>[]
  circuits: readonly WithId<CircuitDoc>[]
  mine: boolean
  empty: string
  /** Shows a + button by the Drills heading that goes here (your own studio). */
  addHref?: string
}) {
  const shown = mine ? circuits : circuits.filter(isPublicCircuit)
  // Drills only: videos, songs and notes saved before they were removed don't show.
  const drills = items.filter((it) => it.type === 'drill' && (mine || isPublicItem(it)))
  return (
    <>
      {shown.length > 0 && <CircuitList circuits={shown} mine={mine} />}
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
                  {mine ? (isPublicItem(it) ? ' · public' : ' · private') : ''}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {drills.length === 0 && <li className="list-row muted">{empty}</li>}
      </ul>
    </>
  )
}

function CircuitList({ circuits, mine }: { circuits: readonly WithId<CircuitDoc>[]; mine: boolean }) {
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
              <span className="studio-row-icon"><Icon name="book" size={24} /></span>
              <Link to={entryHref('circuit', c.id)} className="stack grow studio-circuit-link" style={{ gap: 0 }}>
                <b className="studio-row-title">{c.name}</b>
                <span className="muted studio-row-meta">
                  {plural(c.steps.length, 'drill')}
                  {mine ? (isPublicCircuit(c) ? ' · public' : ' · private') : ''}
                </span>
              </Link>
              {!mine && (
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
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
