import type { WorldNode } from '../../data/client.ts'
import { useEvent, useUser } from '../../data/hooks.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { eventTime } from '@8bit/shared'
import { cardTitle, KIND_COLOR, KIND_LABEL } from './nodeHref.ts'

/** The bottom card for the selected pin: who or what it is, and "Walk there" (your own home: "Go inside"). */
export function NodeCard({ node, walking, onWalk, onClose }: { node: WorldNode; walking: boolean; onWalk: () => void; onClose: () => void }) {
  const person = node.ref?.kind === 'user' && node.kind !== 'me' ? node.ref.id : ''
  const user = useUser(person)
  const event = useEvent(node.ref?.kind === 'event' ? node.ref.id : '')

  let detail: string | null = null
  if (user.data?.catchphrase) detail = `“${user.data.catchphrase}”`
  else if (event.data) detail = eventTime.label(event.data)
  else if (node.kind === 'metro') detail = 'Trains to more regions are on the way'
  else if (node.kind === 'me') detail = 'Home sweet home'
  const sub = `${KIND_LABEL[node.kind]}${node.isNew ? ' · New things since your last visit' : ''}`

  return (
    <section className="map-card" aria-label={cardTitle(node)} data-testid="map-card">
      <div className="row" style={{ alignItems: 'center' }}>
        <div className="map-card-sprite" style={{ background: node.sprite ? 'var(--wall)' : KIND_COLOR[node.kind] }}>
          {node.sprite && <Sprite look={node.sprite} size={2} />}
        </div>
        <div className="stack grow" style={{ gap: 2 }}>
          <h2 className="map-card-title">{cardTitle(node)}</h2>
          <span className="muted" style={{ fontSize: 14 }}>{sub}</span>
          {detail && <span className="map-card-detail">{detail}</span>}
        </div>
        <button type="button" className="btn map-card-close" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="row" style={{ gap: 10 }}>
        <button type="button" className="btn btn-primary grow" onClick={onWalk} disabled={walking}>
          {node.kind === 'me' ? 'Go inside' : walking ? 'Walking…' : 'Walk there'}
        </button>
      </div>
    </section>
  )
}
