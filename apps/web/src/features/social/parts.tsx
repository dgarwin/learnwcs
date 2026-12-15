// Small pieces shared by Find others and the event page.
import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CheckinStatus, SpriteLook } from '@8bit/shared'
import { keys, useAddFriend, usePoke } from '../../data/hooks.ts'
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

/** A friend's poke button: one a day, and it says so kindly. */
export function PokeButton({ to, name, eventId, label = 'Poke' }: { to: string; name: string; eventId?: string; label?: string }) {
  const poke = usePoke()
  const [note, setNote] = useState<string | null>(null)
  const done = poke.isSuccess || note !== null
  return (
    <>
      <button
        type="button"
        className="btn-small"
        aria-label={done ? `Poked ${name}` : `${label === 'Poke' ? 'Poke' : label} ${name}`}
        disabled={done || poke.isPending}
        onClick={() => poke.mutate({ to, eventId }, { onError: (e) => setNote(errorText(e)) })}
      >
        {done ? 'Poked' : label}
      </button>
      {note && <span className="sr-only" role="status">{note}</span>}
    </>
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
