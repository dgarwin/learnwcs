import { BackLink } from '../../ui/BackLink.tsx'
import { AppMenu } from '../../ui/AppMenu.tsx'
import type { UserDoc, WithId } from '@8bit/shared'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useCircuits, useItems, useMe } from '../../data/hooks.ts'
import { SHARE_POSE } from '../../pixel/sharePose.ts'
import { shelfAwards, studioShelf } from '../studio/slots.ts'
import { Studio } from '../../pixel/Studio.tsx'
import { cardRequest, prefetchCard } from '../../share/index.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { cardNudgeDone } from '../home/cardNudge.ts'
import { journeyOnce } from '../onboarding/journey.ts'
import { QrCode } from './QrCode.tsx'
import { cardLink, cardLinkText } from './shareCard.ts'
import './share.css'
import { ShareButtons } from '../../ui/ShareButtons.tsx'

const ROLE_TEXT = { lead: 'Leads', follow: 'Follows', both: 'Leads and follows' } as const


/** S8. Your dance card: sprite in your studio, catchphrase, QR code; share it. */
export function DanceCard({ name, back }: { name: string; back?: string }) {
  const me = useMe()
  if (me.isPending) return <Screen name={name} title="Your dance card" back={back}><Status loading /></Screen>
  if (!me.data) {
    return (
      <Screen name={name} title="Make your dancer first" back={back}>
        <Status error={me.error} />
        <p className="muted">Your dance card shows your dancer, your catchphrase and a code friends can scan.</p>
        <Link to="/start" className="btn btn-primary btn-block">Make my dancer</Link>
      </Screen>
    )
  }
  return <CardBody name={name} back={back} me={me.data} />
}

function CardBody({ name, back, me }: { name: string; back?: string; me: WithId<UserDoc> }) {
  const link = cardLink(me.handle)
  const items = useItems({ kind: 'user', id: me.id })
  const circuits = useCircuits({ kind: 'user', id: me.id })

  useEffect(() => {
    // Safari only shares close to the tap: have the picture ready before it.
    void prefetchCard(me.handle)
    journeyOnce('card_shown', { handle: me.handle })
    // Seen it: Home's "Your dance card is ready" nudge has done its job.
    cardNudgeDone()
  }, [me.handle])

  return (
    <main className="screen dc" data-testid={`screen-${name}`}>
      <div className="screen-head">
        <AppMenu />
        {back && <BackLink fallback={back}><BackIcon /></BackLink>}
        <h1 className="grow dc-title">Your dance card</h1>
      </div>
      <p className="dc-lede">Anyone who scans it can add you, and gets their own dancer too.</p>
      <article className="dc-card" data-testid="dance-card" aria-label={`${me.displayName}’s dance card`}>
        <div className="dc-room">
          <Studio room={me.studio.room} owner={SHARE_POSE(me.sprite, me.move)} shelf={shelfAwards(studioShelf(items.data ?? [], circuits.data ?? []))} />
          {me.catchphrase && <p className="dc-bubble">{me.catchphrase}</p>}
        </div>
        <div className="dc-info">
          <div className="dc-who">
            <b className="dc-name">{me.displayName}</b>
            <span className="muted" style={{ fontSize: 14 }}>{ROLE_TEXT[me.role]} · {me.homeScene.toUpperCase()}</span>
            <span className="dc-cta">Add me on WCS Trainer</span>
            <span className="muted dc-link" data-testid="card-link">{cardLinkText(me.handle)}</span>
          </div>
          <QrCode text={link} size={112} label={`QR code for ${cardLinkText(me.handle)}`} testid="card-qr" />
        </div>
      </article>
      <div style={{ flexGrow: 1 }} />
      <ShareButtons
        request={cardRequest(me.handle)}
        onOutcome={(r, how) => {
          if (r !== 'cancelled' && r !== 'failed') journeyOnce('share', { what: 'card', how: how === 'save' ? 'downloaded' : r })
        }}
      />
      <Link to="/" className="btn btn-block dc-quiet">Go to my world</Link>
    </main>
  )
}

function BackIcon() {
  return (
    <svg width="20" height="24" viewBox="0 0 10 12" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M6 1h2v2H6zM4 3h2v2H4zM2 5h2v2H2zM4 7h2v2H4zM6 9h2v2H6z" fill="currentColor" />
    </svg>
  )
}
