import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAddPlace, useMe } from '../../data/hooks.ts'
import { Screen } from '../../ui/Screen.tsx'

/** S13. Scan a code. WS-ONBOARD adds the camera; for now a code can be typed. */
export function Scan() {
  const me = useMe()
  const addPlace = useAddPlace()
  const navigate = useNavigate()
  const [code, setCode] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    addPlace.mutate(code.trim().toUpperCase(), { onSuccess: (r) => navigate(`/e/${r.eventId}`) })
  }

  return (
    <Screen name="scan" title="Point at a code" back="/">
      <div className="pixelated" aria-hidden="true" style={{ aspectRatio: '1', borderRadius: 8, border: '3px dashed var(--line)', background: '#111114' }} />
      <form className="stack" onSubmit={submit} aria-label="Enter a code">
        <label className="field">
          <span className="label">Or type the code under it</span>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BOPNIGHT" autoCapitalize="characters" />
        </label>
        <button type="submit" className="btn btn-block" disabled={!code.trim() || addPlace.isPending}>Add to my world</button>
        {addPlace.isError && <p role="alert" className="muted">No event has that code.</p>}
      </form>
      {me.data && (
        <Link to="/share/card" className="btn btn-primary btn-block">Show my code</Link>
      )}
    </Screen>
  )
}
