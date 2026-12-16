import { Weekday } from '@8bit/shared'
import type { SettingsDoc } from '@8bit/shared'
import { useMemo, useState } from 'react'
import { useSaveSettings, useSettings } from '../../data/hooks.ts'
import { pushErrorMessage } from '../../pwa/push.ts'
import { useEnablePush } from '../../pwa/usePush.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import './reminders.css'

type Prefs = SettingsDoc['reminders']

const DAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
}
/** The backoff, as the job runs it (packages/shared backoff.GAPS). */
const GAPS = [1, 2, 4, 8, 16]

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function timeZones(current: string): string[] {
  let all: string[] = []
  try {
    all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  } catch {
    all = []
  }
  const set = new Set([...all, current, deviceTimeZone(), 'UTC'])
  return [...set].sort()
}

function Switch({ label, checked, disabled, note, onChange, describedBy }: {
  label: string
  checked: boolean
  disabled?: boolean
  note?: string
  describedBy?: string
  onChange?: (on: boolean) => void
}) {
  return (
    <div className={`rm-row${disabled ? ' is-off' : ''}`}>
      <span className="rm-row-text">
        <b>{label}</b>
        {note && <span>{note}</span>}
      </span>
      <button
        type="button"
        role="switch"
        className="rm-switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
      >
        <span className="rm-track" aria-hidden="true">
          <span className="rm-knob" />
        </span>
      </button>
    </div>
  )
}

/** S25. Reminders: push on or off, days, time and time zone. Email and text come later. */
export function Reminders() {
  const settings = useSettings()
  const save = useSaveSettings()
  const enablePush = useEnablePush()
  const [pushBusy, setPushBusy] = useState(false)
  const [pushNote, setPushNote] = useState<string | null>(null)
  const r = settings.data?.reminders
  const zones = useMemo(() => timeZones(r?.tz ?? deviceTimeZone()), [r?.tz])
  const device = deviceTimeZone()

  const update = (next: Partial<Prefs>) => {
    if (!r) return
    save.mutate({ reminders: { ...r, ...next } })
  }

  // Turning push on is the only place the app asks for notification permission.
  const togglePush = async (on: boolean) => {
    if (!r) return
    setPushNote(null)
    if (!on) {
      update({ push: false })
      return
    }
    setPushBusy(true)
    const res = await enablePush()
    setPushBusy(false)
    if ('error' in res) {
      setPushNote(pushErrorMessage(res.error))
      return
    }
    update({ push: true })
  }

  const toggleDay = (d: Weekday) => {
    if (!r) return
    const days = r.days.includes(d) ? r.days.filter((x) => x !== d) : Weekday.options.filter((x) => x === d || r.days.includes(x))
    update({ days })
  }

  return (
    <Screen name="reminders" title="Reminders" back="/settings">
      <div className="rm-preview" aria-label="Example reminder" role="img">
        <span className="rm-preview-icon" aria-hidden="true">8B</span>
        <span className="rm-preview-text" aria-hidden="true">
          <b>8 Bit WCS</b>
          <span>Maya left a new drill in their studio: “Anchor step”. Got a minute?</span>
        </span>
      </div>
      <p className="rm-caption">Reminders point at something new in your world, never at a missed day.</p>
      <Status loading={settings.isPending} error={settings.error} />
      {r && (
        <>
          <section className="rm-list" aria-label="How we reach you">
            <Switch
              label="Push notifications"
              checked={r.push}
              disabled={pushBusy}
              describedBy={pushNote ? 'push-note' : undefined}
              onChange={(on) => void togglePush(on)}
            />
            <Switch label="Email" note="Coming later" checked={false} disabled />
            <Switch label="Text message" note="Coming later" checked={false} disabled />
          </section>
          {pushNote && (
            <p id="push-note" className="muted" role="status" data-testid="push-note">
              {pushNote}
            </p>
          )}

          <section className="rm-when" aria-labelledby="rm-when-h">
            <h2 id="rm-when-h" className="rm-h">When</h2>
            <div className="rm-days" role="group" aria-label="Days" data-testid="reminder-days">
              {Weekday.options.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="rm-day"
                  aria-pressed={r.days.includes(d)}
                  aria-label={DAY_NAMES[d]}
                  onClick={() => toggleDay(d)}
                >
                  {d[0].toUpperCase()}
                </button>
              ))}
            </div>
            <div className="rm-field">
              <label htmlFor="rm-time">Time</label>
              <input
                id="rm-time"
                type="time"
                className="rm-input"
                value={r.time}
                onChange={(e) => {
                  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.target.value)) update({ time: e.target.value })
                }}
              />
            </div>
            <div className="rm-field">
              <label htmlFor="rm-tz">Time zone</label>
              <select id="rm-tz" className="rm-input" value={r.tz} onChange={(e) => update({ tz: e.target.value })}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            {r.tz !== device && (
              <button type="button" className="btn rm-device" onClick={() => update({ tz: device })}>
                Use this phone’s time zone ({device.replace(/_/g, ' ')})
              </button>
            )}
            {r.days.length === 0 && <p className="muted">No days picked, so no reminders. That’s fine too.</p>}
            <p className="rm-saved" role="status" aria-live="polite" data-testid="reminders-saved">
              {save.isPending ? 'Saving…' : save.isError ? 'Couldn’t save that. Try again?' : save.isSuccess ? 'Saved' : ''}
            </p>
          </section>
        </>
      )}

      <section className="rm-backoff" aria-labelledby="rm-backoff-h">
        <h2 id="rm-backoff-h" className="rm-h">We back off if you’re busy</h2>
        <p>
          We only nudge you when something new is waiting: a poke, a friend’s new video or circuit, or one of your
          places dancing tonight. Nothing new, no nudge. If you don’t open the app, each reminder waits twice as long
          as the last, then they stop. Opening the app starts it over.
        </p>
        <div className="rm-bars" aria-hidden="true">
          {GAPS.map((g, i) => (
            <span key={g} style={{ flex: g, opacity: 1 - i * 0.15 }} />
          ))}
          <em>stop</em>
        </div>
        <p className="rm-bar-labels">
          <span>1 day</span>
          <span>2</span>
          <span>4</span>
          <span>8</span>
          <span>16 days</span>
        </p>
      </section>
    </Screen>
  )
}
