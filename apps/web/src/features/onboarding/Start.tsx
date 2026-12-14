import { Room } from '@8bit/shared'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { NotFound } from '../../app/NotFound.tsx'
import { useItems, useMe, useProfile } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { SpriteBox } from '../../ui/SpriteBox.tsx'
import { CATCHPHRASE_PRESETS, START_STEPS, STARTER_HANDLE, type StartStepId } from './steps.ts'

/** /start/* : first-time setup (J3). Shells only; WS-ONBOARD builds the real steps. */
export function Start() {
  const { step = 'dancer' } = useParams()
  const [params] = useSearchParams()
  const index = START_STEPS.findIndex((s) => s.id === step)
  if (index < 0) return <NotFound />
  const current = START_STEPS[index]
  const next = START_STEPS[index + 1]
  const query = params.toString() ? `?${params}` : ''
  const nextHref = next ? `/start/${next.id}${query}` : '/'
  const back = index === 0 ? undefined : `/start/${START_STEPS[index - 1].id}${query}`

  return (
    <Screen name={`start-${current.id}`} title={current.title} back={back}>
      <p className="label" aria-label={`Step ${index + 1} of ${START_STEPS.length}`}>
        Step {index + 1} of {START_STEPS.length}
      </p>
      <StepBody step={current.id} from={params.get('from')} />
      <div style={{ marginTop: 'auto' }} className="stack">
        <Link to={nextHref} className="btn btn-primary btn-block">{next ? 'Next' : 'Go to my world'}</Link>
        {current.id !== 'dancer' && current.id !== 'save' && next && (
          <Link to={nextHref} className="btn btn-block" style={{ border: 0, background: 'none', color: 'var(--muted)' }}>Skip</Link>
        )}
      </div>
    </Screen>
  )
}

function StepBody({ step, from }: { step: StartStepId; from: string | null }) {
  switch (step) {
    case 'dancer':
      return <Dancer />
    case 'catchphrase':
      return <Catchphrase />
    case 'studio':
      return <StudioPick />
    case 'save':
      return (
        <div className="stack">
          <p className="muted">Keep your dancer and your friends on any phone.</p>
          <button type="button" className="btn btn-block" disabled>Continue with Google</button>
          <button type="button" className="btn btn-block" disabled>Email me a sign-in link</button>
        </div>
      )
    case 'visit':
      return <FirstVisit handle={from ?? STARTER_HANDLE} />
    case 'card':
      return <Card />
  }
}

function Dancer() {
  const me = useMe()
  const [role, setRole] = useState<'lead' | 'follow' | 'both'>(me.data?.role ?? 'both')
  return (
    <div className="stack">
      <div className="stage pixelated" style={{ height: 180 }}>
        <div className="stage-sprite"><SpriteBox look={me.data?.sprite} size={96} /></div>
      </div>
      <p className="label">I dance</p>
      <div className="row" role="group" aria-label="Role">
        {(['lead', 'follow', 'both'] as const).map((r) => (
          <button key={r} type="button" className="chip grow" aria-pressed={role === r} onClick={() => setRole(r)}>
            {r === 'lead' ? 'Lead' : r === 'follow' ? 'Follow' : 'Both'}
          </button>
        ))}
      </div>
    </div>
  )
}

function Catchphrase() {
  const [text, setText] = useState('')
  return (
    <div className="stack">
      <label className="field">
        <span className="label">One line, up to 40 characters</span>
        <input className="input" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say something" />
      </label>
      <div className="row wrap" style={{ gap: 8 }}>
        {CATCHPHRASE_PRESETS.map((p) => (
          <button key={p} type="button" className="chip" onClick={() => setText(p)}>{p}</button>
        ))}
      </div>
    </div>
  )
}

function StudioPick() {
  const [room, setRoom] = useState<Room>('den')
  return (
    <div className="stack">
      <p className="muted">Pick a room. You can add one thing to share now, or later.</p>
      <div className="row wrap" role="group" aria-label="Room" style={{ gap: 8 }}>
        {Room.options.map((r) => (
          <button key={r} type="button" className="chip" aria-pressed={room === r} onClick={() => setRoom(r)}>
            {r[0].toUpperCase() + r.slice(1)}
          </button>
        ))}
      </div>
    </div>
  )
}

function FirstVisit({ handle }: { handle: string }) {
  const profile = useProfile(handle)
  const items = useItems({ kind: 'user', id: profile.data?.uid ?? '' })
  return (
    <div className="stack">
      <Status loading={profile.isPending} error={profile.error} />
      {profile.data && <p className="muted">You’re in {profile.data.displayName}’s studio. Tap anything to open it.</p>}
      <ul className="list">
        {items.data?.filter((i) => i.inStudio).map((i) => (
          <li key={i.id} className="list-row"><span className="grow">{i.title}</span><span className="muted">{i.type}</span></li>
        ))}
      </ul>
    </div>
  )
}

function Card() {
  const me = useMe()
  const handle = me.data?.handle
  return (
    <div className="stack">
      <div className="card card-outline row">
        <SpriteBox look={me.data?.sprite} size={64} />
        <div className="grow">
          <b>{me.data?.displayName ?? 'You'}</b>
          <p className="muted">{me.data?.catchphrase}</p>
        </div>
      </div>
      {handle && <p className="muted">Your link: 8bitwcs.com/u/{handle}</p>}
      <Link to="/share/card" className="btn btn-block">Share my card</Link>
    </div>
  )
}
