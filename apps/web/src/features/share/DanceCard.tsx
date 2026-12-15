import type { UserDoc, WithId } from '@8bit/shared'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '../../data/hooks.ts'
import { Studio } from '../../pixel/Studio.tsx'
import { prefetchCard } from '../../share/index.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { cardNudgeDone } from '../home/cardNudge.ts'
import { journey, journeyOnce } from '../onboarding/journey.ts'
import { MyCode } from './MyCode.tsx'
import { QrCode } from './QrCode.tsx'
import { cardLink, cardLinkText, shareMyCard, type CardShareOutcome } from './shareCard.ts'
import './share.css'

const ROLE_TEXT = { lead: 'Leads', follow: 'Follows', both: 'Leads and follows' } as const

const OUTCOME_TEXT: Record<CardShareOutcome, string> = {
  shared: 'Shared. Anyone who opens it can add you.',
  'shared-link': 'Link shared. Anyone who opens it can add you.',
  copied: 'Link copied. Paste it anywhere.',
  cancelled: '',
  failed: 'Sharing isn’t available here. Your link is below to copy.',
}

/** S8. Your dance card: sprite in your studio, catchphrase, QR code; share it or show the code full screen. */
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
  const [outcome, setOutcome] = useState<CardShareOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)
  const link = cardLink(me.handle)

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
        {back && <Link to={back} className="back" aria-label="Back"><BackIcon /></Link>}
        <h1 className="grow dc-title">Your dance card is ready</h1>
      </div>
      <p className="dc-lede">Anyone who scans it can add you, and gets their own dancer too.</p>
      <article className="dc-card" data-testid="dance-card" aria-label={`${me.displayName}’s dance card`}>
        <div className="dc-room">
          <Studio room={me.studio.room} look={me.sprite} />
          {me.catchphrase && <p className="dc-bubble">{me.catchphrase}</p>}
        </div>
        <div className="dc-info">
          <div className="dc-who">
            <b className="dc-name">{me.displayName}</b>
            <span className="muted" style={{ fontSize: 14 }}>{ROLE_TEXT[me.role]} · {me.homeScene.toUpperCase()}</span>
            <span className="dc-cta">Add me on 8 Bit WCS</span>
            <span className="muted dc-link" data-testid="card-link">{cardLinkText(me.handle)}</span>
          </div>
          <QrCode text={link} size={112} label={`QR code for ${cardLinkText(me.handle)}`} testid="card-qr" />
        </div>
      </article>
      <p className="dc-status" role="status" aria-live="polite">{outcome ? OUTCOME_TEXT[outcome] : ''}</p>
      <div style={{ flexGrow: 1 }} />
      <div className="stack" style={{ gap: 12 }}>
        <button
          type="button"
          className="btn btn-primary btn-block dc-share"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            const r = await shareMyCard(me.handle)
            setBusy(false)
            setOutcome(r)
            if (r !== 'cancelled' && r !== 'failed') journeyOnce('share', { what: 'card', how: r })
          }}
        >
          Share my card
        </button>
        <button
          type="button"
          className="btn btn-block"
          style={{ minHeight: 54, fontSize: 16 }}
          onClick={() => {
            journey('my_code_shown', { from: 'card' })
            setFull(true)
          }}
        >
          Show my QR code full screen
        </button>
        <Link to="/" className="btn btn-block dc-quiet">Go to my world</Link>
      </div>
      {full && <MyCode me={me} onClose={() => setFull(false)} />}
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
