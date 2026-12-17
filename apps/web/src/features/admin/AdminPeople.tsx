// /admin/people: find a dancer by handle and make them a coach (or not).
import { useState } from 'react'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useAdminPeople, useSetCoach, isForbidden } from './hooks.ts'
import { AdminOnly } from './parts.tsx'
import '../block/block.css'

export function AdminPeople() {
  const [q, setQ] = useState('')
  const people = useAdminPeople(q.trim().toLowerCase())
  const setCoach = useSetCoach()
  if (isForbidden(people.error)) return <Screen name="admin-people" title="People" back="/admin"><AdminOnly /></Screen>

  return (
    <Screen name="admin-people" title="People" back="/admin">
      <input
        className="input"
        type="search"
        aria-label="Search by handle"
        placeholder="Search by handle, like maya"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <Status loading={people.isPending} error={people.error} />
      {people.data?.length === 0 && <p className="muted">No one with a handle like that.</p>}
      <ul className="list adm-scroll" data-testid="admin-people">
        {people.data?.map((p) => (
          <li key={p.uid} className="list-row">
            <span className="grow stack" style={{ gap: 0, minWidth: 0 }}>
              <b>{p.displayName}</b>
              <span className="muted" style={{ fontSize: 14 }}>@{p.handle} · {p.homeScene.toUpperCase()}</span>
            </span>
            <button
              type="button"
              role="switch"
              className="add-switch"
              aria-checked={p.coach}
              aria-label={`Coach: ${p.displayName}`}
              disabled={setCoach.isPending}
              onClick={() => setCoach.mutate({ uid: p.uid, coach: !p.coach })}
            />
          </li>
        ))}
      </ul>
      {setCoach.isError && <p role="alert" className="muted">That didn’t go through. Please try again.</p>}
    </Screen>
  )
}
