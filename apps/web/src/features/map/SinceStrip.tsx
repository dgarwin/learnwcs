import { useState } from 'react'
import { Link } from 'react-router'
import { useSinceLastTime } from '../../data/hooks.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { useBlocked } from '../block/hooks.ts'

const SHOWN = 4

/** "Since last time", folded into the bottom of the map: the newest thing, tap for the rest. Pokes land here. */
export function SinceStrip() {
  const feed = useSinceLastTime()
  const blocked = useBlocked()
  const [open, setOpen] = useState(false)
  const entries = feed.data ? blocked.visible(feed.data, (e) => (e.who.ref.kind === 'user' ? e.who.ref.id : null)) : []
  if (entries.length === 0) return null
  const [first] = entries
  const more = entries.length - 1

  if (!open) {
    return (
      <button type="button" className="map-since" aria-expanded={false} aria-controls="map-since-list" onClick={() => setOpen(true)} data-testid="map-since">
        <span className="map-since-sprite"><Sprite look={first.who.sprite} height={36} /></span>
        <span className="grow map-since-text"><b>{first.who.name}</b> {first.text}</span>
        {more > 0 && <span className="map-since-more">+{more}</span>}
      </button>
    )
  }
  return (
    <section className="map-since-card" id="map-since-list" aria-labelledby="map-since-h" data-testid="map-since-list">
      <div className="row">
        <h2 id="map-since-h" className="grow map-since-h">Since last time</h2>
        <button type="button" className="map-card-close" aria-label="Close since last time" aria-expanded onClick={() => setOpen(false)}>×</button>
      </div>
      <ul className="map-since-ul">
        {entries.slice(0, SHOWN).map((e) => (
          <li key={e.id}>
            <Link to={e.href} className="map-since-row">
              <span className="map-since-sprite"><Sprite look={e.who.sprite} height={36} /></span>
              <span className="grow map-since-text"><b>{e.who.name}</b> {e.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      {entries.length > SHOWN && <p className="map-since-rest">and {entries.length - SHOWN} more</p>}
    </section>
  )
}
