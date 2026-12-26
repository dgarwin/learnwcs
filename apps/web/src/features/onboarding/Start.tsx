import { useEffect, useRef } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { DanceCard } from '../share/DanceCard.tsx'
import { onboardAuth } from './auth.ts'
import { readDraft, writeDraft } from './draft.ts'
import { FirstVisit } from './FirstVisit.tsx'
import { journey } from './journey.ts'
import { MakeDancer } from './MakeDancer.tsx'
import { SaveDancer } from './SaveDancer.tsx'
import { StarterDrills } from './StarterDrills.tsx'
import { START_STEPS, type StartStepId } from './steps.ts'
import './onboarding.css'

const HANDLE = /^[a-z0-9_]{3,20}$/
const EVENT = /^[A-Z0-9]{4,10}$/

/** Remembers who (or which poster) brought the player in, from ?from=, ?via= and ?event=. */
function useRemember() {
  const [params] = useSearchParams()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    const from = params.get('from')?.toLowerCase()
    const via = params.get('via')
    const event = params.get('event')?.toUpperCase()
    const shared = params.get('shared')
    const patch: Parameters<typeof writeDraft>[0] = {}
    if (from && HANDLE.test(from) && from !== readDraft().from) patch.from = from
    if (via === 'qr' || via === 'link') patch.via = via
    if (event && EVENT.test(event)) patch.event = event
    if (shared && /^[A-Za-z0-9_-]{1,80}$/.test(shared)) patch.shared = shared
    if (Object.keys(patch).length) writeDraft(patch)
  }, [params])
}

/** /start/* : first-time setup (J3, canvas S2–S8). */
export function Start() {
  const { step = 'dancer' } = useParams()
  useRemember()
  const known = START_STEPS.some((s) => s.id === step)

  useEffect(() => {
    if (!known) return
    if (step === 'dancer') journey('onboard_started', { from: readDraft().from, event: readDraft().event })
    // An account from the first step on (anonymous until the save step links it).
    if (step !== 'visit' && step !== 'card') void onboardAuth().ensureAnonymous()
  }, [step, known])

  const [params] = useSearchParams()
  // Steps since folded in or removed: your move (everyone starts with the
  // floss), "What are you here for?", the catchphrase (now on the dancer
  // step) and the studio. An old link goes on to picking drills.
  if (step === 'move' || step === 'learn' || step === 'catchphrase' || step === 'studio') return <Navigate to={{ pathname: '/start/drills', search: params.toString() }} replace />
  if (!known) return <NotFound />
  const from = params.get('from')?.toLowerCase() ?? readDraft().from
  return <StepScreen step={step as StartStepId} from={from && HANDLE.test(from) ? from : undefined} />
}

function StepScreen({ step, from }: { step: StartStepId; from?: string }) {
  switch (step) {
    case 'dancer':
      return <MakeDancer back={from ? `/u/${from}` : undefined} />
    case 'drills':
      return <StarterDrills />
    case 'save':
      return <SaveDancer />
    case 'visit':
      return <FirstVisit />
    case 'card':
      return <DanceCard name="start-card" />
  }
}
