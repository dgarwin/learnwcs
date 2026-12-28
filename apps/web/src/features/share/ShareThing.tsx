import './share.css'
import type { CircuitDoc, ItemDoc, WithId } from '@8bit/shared'
import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useCircuit, useItem, useItemsById, useMe, useSetPublic, useShareLink } from '../../data/hooks.ts'
import { prefetchImage, sharedImageUrl, type ShareRequest } from '../../share/index.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { ShareButtons } from '../../ui/ShareButtons.tsx'
import { SharePicture } from '../../ui/SharePicture.tsx'
import { isPublicCircuit, isPublicItem } from '../content/publicity.ts'
import { collectionShare, drillShare, sharedUrl } from '../shared/links.ts'

type Kind = 'drill' | 'collection'
const KINDS: readonly string[] = ['drill', 'collection']

/**
 * /share/drill/:id and /share/collection/:id: share a drill or a collection
 * the way everything else shares, with its picture (the drills, who shared
 * it and a QR code), Share and Save image. Sharing your own makes it public;
 * the page says so, and where to make it private again.
 */
export function ShareThing() {
  const { kind = '', id = '' } = useParams()
  if (!KINDS.includes(kind) || !id) return <NotFound />
  return kind === 'drill' ? <ShareDrill id={id} /> : <ShareCollection id={id} />
}

function ShareDrill({ id }: { id: string }) {
  const item = useItem(id)
  const me = useMe()
  const it = item.data
  if (!it || !me.data) return <Waiting kind="drill" back={`/c/${encodeURIComponent(id)}`} pending={item.isPending || me.isPending} error={item.error} />
  return <ShareBody kind="drill" target={{ kind: 'item', item: it }} uid={me.data.id} />
}

function ShareCollection({ id }: { id: string }) {
  const circuit = useCircuit(id)
  const me = useMe()
  const c = circuit.data
  const drills = useItemsById(c?.steps.map((s) => s.itemId) ?? [])
  if (!c || !me.data || drills.some((d) => d.isPending)) {
    return <Waiting kind="collection" back={`/circuits/${encodeURIComponent(id)}`} pending={circuit.isPending || me.isPending || !!c} error={circuit.error} />
  }
  const items = new Map<string, ItemDoc>()
  drills.forEach((d, i) => d.data && items.set(c.steps[i].itemId, d.data))
  return <ShareBody kind="collection" target={{ kind: 'circuit', circuit: c, items }} uid={me.data.id} />
}

function Waiting({ kind, back, pending, error }: { kind: Kind; back: string; pending: boolean; error: unknown }) {
  return (
    <Screen name="share-thing" title={`Share this ${kind}`} back={back}>
      <Status loading={pending} error={error} />
      {!pending && <p className="muted">This {kind} isn’t here any more, or isn’t yours to share.</p>}
    </Screen>
  )
}

type Target = { kind: 'item'; item: WithId<ItemDoc> } | { kind: 'circuit'; circuit: WithId<CircuitDoc>; items: ReadonlyMap<string, ItemDoc> }

function ShareBody({ kind, target, uid }: { kind: Kind; target: Target; uid: string }) {
  const setPublic = useSetPublic()
  const link = useShareLink()
  const shareId = link.data ?? null
  const failed = setPublic.isError || link.isError
  const started = useRef(false)
  const back = target.kind === 'item' ? `/c/${encodeURIComponent(target.item.id)}` : `/circuits/${encodeURIComponent(target.circuit.id)}`
  const mine = (target.kind === 'item' ? target.item.owner : target.circuit.owner).kind === 'user'
    && (target.kind === 'item' ? target.item.owner.id : target.circuit.owner.id) === uid
  const what = target.kind === 'item' ? drillShare(target.item, uid) : collectionShare(target.circuit, target.items, uid)
  const title = what.input.title

  async function make() {
    // Sharing makes it public: the link, and anyone who follows it to the app, can see it.
    if (mine && target.kind === 'item' && !isPublicItem(target.item)) await setPublic.mutateAsync({ kind: 'item', item: target.item, pub: true })
    if (mine && target.kind === 'circuit' && !isPublicCircuit(target.circuit)) await setPublic.mutateAsync({ kind: 'circuit', circuit: target.circuit, pub: true })
    const saved = await link.mutateAsync(what)
    // Safari only shares close to the tap: have the picture ready before it.
    void prefetchImage(sharedImageUrl(saved), filename(kind))
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    // Once, when the page opens.
    if (what.input.drills.length) make().catch(() => {})
  })

  const request: ShareRequest | null = shareId
    ? { image: sharedImageUrl(shareId), url: sharedUrl(shareId), title, text: `A ${kind} to practice: ${title} (WCS Trainer)`, filename: filename(kind) }
    : null

  return (
    <Screen name="share-thing" title={`Share this ${kind}`} back={back}>
      {mine && (
        <p className="card share-public-note" data-testid="share-public-note">
          Sharing makes this {kind} public: anyone can see it, and it’s on your studio’s shelf.{' '}
          To make it private again, go back to <Link to={back}>the {kind}</Link>.
        </p>
      )}
      {what.input.drills.length === 0 ? (
        <p className="muted" role="status">There’s nothing in it to share yet.</p>
      ) : (
        <>
          <SharePicture image={shareId ? sharedImageUrl(shareId) : null} alt={`${title}: ${kind === 'collection' ? 'its drills, ' : ''}who shared it and a QR code to open it`} />
          {failed && (
            <p role="alert" className="muted">
              The link didn’t save. <button type="button" className="btn" onClick={() => make().catch(() => {})}>Try again</button>
            </p>
          )}
          <ShareButtons request={request} />
        </>
      )}
    </Screen>
  )
}

const filename = (kind: Kind) => `wcstrainer-${kind}.png`
