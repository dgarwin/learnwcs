// Small pieces shared by Find others and the event page.
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CheckinStatus, SpriteLook } from '@8bit/shared'
import { Link } from 'react-router'
import { keys, useAddFriend } from '../../data/hooks.ts'
import { possessive } from '../content/format.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { errorText, useCheckinAction } from './data.ts'
import './social.css'

export function PersonRow({ look, name, line, action, testid }: {
  look?: SpriteLook
  name: string
  line: ReactNode
  action?: ReactNode
  testid?: string
}) {
  return (
    <li className="person" data-testid={testid}>
      <span className="person-sprite"><Sprite look={look} height={50} /></span>
      <span className="person-text"><b>{name}</b><span>{line}</span></span>
      {action}
    </li>
  )
}

/** A friend's row action: go and see their studio (their drills and circuits). */
export function VisitButton({ uid, name }: { uid: string; name: string }) {
  return (
    <Link to={`/s/${encodeURIComponent(uid)}`} className="btn-small" aria-label={`Visit ${possessive(name)} studio`}>
      Studio
    </Link>
  )
}

/** Add someone you're near as a friend, with no code to scan. */
export function AddButton({ handle, name }: { handle: string; name: string }) {
  const add = useAddFriend()
  const qc = useQueryClient()
  return (
    <button
      type="button"
      className="btn-small-gold"
      aria-label={add.isSuccess ? `${name} is your friend` : `Add ${name}`}
      disabled={add.isPending || add.isSuccess}
      onClick={() => add.mutate({ handle, via: 'nearby' }, { onSuccess: () => qc.invalidateQueries({ queryKey: keys.nearby() }) })}
    >
      {add.isSuccess ? 'Added' : 'Add'}
    </button>
  )
}

const DONE: Record<CheckinStatus, string> = {
  here: 'You’re checked in: here tonight.',
  home: 'You’re dancing from home tonight.',
}

/** "I'm here" (asks for the location on this tap only) and "Dancing from home". */
export function CheckinButtons({ eventId, eventName, mine, big }: { eventId: string; eventName: string; mine: CheckinStatus | null; big?: boolean }) {
  const act = useCheckinAction(eventId)
  const status = act.isSuccess ? act.variables : mine
  return (
    <div className="stack" style={{ gap: 8 }}>
      {big ? (
        <div className="stack" style={{ gap: 12 }}>
          <button type="button" className="btn btn-primary btn-block" aria-pressed={status === 'here'} disabled={act.isPending}
            onClick={() => act.mutate('here')}>
            {status === 'here' ? 'You’re here' : 'I’m here: check in'}
          </button>
          <button type="button" className="btn btn-block" aria-pressed={status === 'home'} disabled={act.isPending}
            onClick={() => act.mutate('home')}>
            Dancing from home
          </button>
        </div>
      ) : (
        <div className="checkin-row" role="group" aria-label={`Check in to ${eventName}`}>
          <button type="button" className="btn" aria-pressed={status === 'here'} disabled={act.isPending} onClick={() => act.mutate('here')}>
            I’m here
          </button>
          <button type="button" className="btn" aria-pressed={status === 'home'} disabled={act.isPending} onClick={() => act.mutate('home')}>
            Dancing from home
          </button>
        </div>
      )}
      <p className="notice" role="status" data-tone={act.isError ? 'warn' : status ? 'ok' : undefined} data-testid={`checkin-status-${eventId}`}>
        {act.isPending ? (act.variables === 'here' ? 'Checking you’re there…' : 'Checking in…')
          : act.isError ? errorText(act.error)
          : status ? DONE[status] : ''}
      </p>
    </div>
  )
}
