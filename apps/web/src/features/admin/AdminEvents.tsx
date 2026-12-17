// /admin/events: every dance, and a form to add one or change one (?id=).
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { AdminEvent, AdminEventReq } from '@8bit/shared'
import { DataError } from '../../data/client.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { useAdminEvents, useSaveEvent, isForbidden } from './hooks.ts'
import { AdminOnly } from './parts.tsx'
import '../block/block.css'

const DAYS = [['MO', 'Mon'], ['TU', 'Tue'], ['WE', 'Wed'], ['TH', 'Thu'], ['FR', 'Fri'], ['SA', 'Sat'], ['SU', 'Sun']] as const
const dayOf = (schedule: string) => /BYDAY=([A-Z]{2})/.exec(schedule)?.[1] ?? ''
const dayName = (schedule: string) => DAYS.find(([d]) => d === dayOf(schedule))?.[1] ?? 'Custom'

export function AdminEvents() {
  const [params] = useSearchParams()
  const list = useAdminEvents()
  const edit = params.get('edit')
  if (isForbidden(list.error)) return <Screen name="admin-events" title="Dances" back="/admin"><AdminOnly /></Screen>
  if (edit !== null) {
    if (list.isPending) return <Screen name="admin-event" title="Dance" back="/admin/events"><Status loading /></Screen>
    const ev = list.data?.find((e) => e.id === edit)
    return <EventForm key={edit} event={ev} />
  }
  return (
    <Screen name="admin-events" title="Dances" back="/admin" action={<Link to="/admin/events?edit=" className="btn">+ New</Link>}>
      <Status loading={list.isPending} error={list.error} />
      <ul className="list adm-scroll" data-testid="admin-events">
        {list.data?.map((e) => (
          <li key={e.id}>
            <Link to={`/admin/events?edit=${encodeURIComponent(e.id)}`} className="list-row">
              <span className="grow stack" style={{ gap: 0, minWidth: 0 }}>
                <b>{e.name}</b>
                <span className="muted" style={{ fontSize: 14 }}>{dayName(e.schedule)} {e.startTime}–{e.endTime} · {e.scene.toUpperCase()} · {e.code}</span>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  )
}

type Form = Omit<AdminEventReq, 'lat' | 'lng'> & { lat: string; lng: string }

function fromEvent(e?: AdminEvent): Form {
  if (!e) {
    return {
      name: '', schedule: 'FREQ=WEEKLY;BYDAY=TH', startTime: '20:00', endTime: '23:00',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone, venue: '', lat: '', lng: '', scene: '', code: '',
    }
  }
  return {
    id: e.id, name: e.name, schedule: e.schedule, startTime: e.startTime, endTime: e.endTime, tz: e.tz,
    venue: e.venue, lat: String(e.geo.lat), lng: String(e.geo.lng), scene: e.scene, code: e.code,
  }
}

function EventForm({ event }: { event?: AdminEvent }) {
  const navigate = useNavigate()
  const save = useSaveEvent()
  const [f, setF] = useState<Form>(() => fromEvent(event))
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }))
  const ready = f.name.trim() && f.venue.trim() && f.scene && f.code && f.lat && f.lng

  const submit = async () => {
    setError(null)
    const lat = Number(f.lat)
    const lng = Number(f.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return setError('The map spot needs a latitude and a longitude.')
    try {
      await save.mutateAsync({ ...f, ...(event ? { id: event.id } : {}), lat, lng, scene: f.scene.toLowerCase(), code: f.code.toUpperCase() })
      void navigate('/admin/events', { replace: true })
    } catch (e) {
      setError(e instanceof DataError && e.code === 'conflict' ? 'Another dance already has that poster code.' : 'Check the fields: that didn’t save.')
    }
  }
  const here = () => navigator.geolocation?.getCurrentPosition((p) => set({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }))

  const field = (label: string, key: keyof Form, props: Record<string, unknown> = {}) => (
    <label className="field adm-field">
      <span className="label">{label}</span>
      <input className="input" value={String(f[key] ?? '')} onChange={(e) => set({ [key]: e.target.value } as Partial<Form>)} {...props} />
    </label>
  )

  return (
    <Screen name="admin-event" title={event ? 'Edit dance' : 'New dance'} back="/admin/events">
      <form className="stack adm-form" style={{ gap: 10 }} noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        {field('Name', 'name', { maxLength: 60 })}
        {field('Venue', 'venue', { maxLength: 80 })}
        <div className="row" role="radiogroup" aria-label="Night" style={{ gap: 4, flexWrap: 'wrap' }}>
          {DAYS.map(([d, label]) => (
            <button key={d} type="button" role="radio" className="chip" aria-checked={dayOf(f.schedule) === d} onClick={() => set({ schedule: `FREQ=WEEKLY;BYDAY=${d}` })}>{label}</button>
          ))}
        </div>
        <div className="row" style={{ gap: 8 }}>
          {field('Starts', 'startTime', { type: 'time' })}
          {field('Ends', 'endTime', { type: 'time' })}
        </div>
        <div className="row" style={{ gap: 8 }}>
          {field('Scene', 'scene', { placeholder: 'dc', maxLength: 20 })}
          {field('Poster code', 'code', { placeholder: 'BOPNIGHT', maxLength: 10 })}
        </div>
        {field('Time zone', 'tz')}
        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
          {field('Latitude', 'lat', { inputMode: 'decimal' })}
          {field('Longitude', 'lng', { inputMode: 'decimal' })}
          <button type="button" className="btn" onClick={here}>Here</button>
        </div>
        {error && <p role="alert" className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={!ready || save.isPending}>{save.isPending ? 'Saving…' : 'Save dance'}</button>
      </form>
    </Screen>
  )
}
