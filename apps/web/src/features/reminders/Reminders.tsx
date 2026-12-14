import { Weekday } from '@8bit/shared'
import { useState } from 'react'
import { useSaveSettings, useSettings } from '../../data/hooks.ts'
import { pushErrorMessage } from '../../pwa/push.ts'
import { useEnablePush } from '../../pwa/usePush.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S25. Reminders: push on or off, days, time. Email and text come later. */
export function Reminders() {
  const settings = useSettings()
  const save = useSaveSettings()
  const enablePush = useEnablePush()
  const [pushBusy, setPushBusy] = useState(false)
  const [pushNote, setPushNote] = useState<string | null>(null)
  const r = settings.data?.reminders

  // Turning push on is the only place the app asks for notification permission.
  const togglePush = async (on: boolean) => {
    if (!r) return
    setPushNote(null)
    if (!on) {
      save.mutate({ reminders: { ...r, push: false } })
      return
    }
    setPushBusy(true)
    const res = await enablePush()
    setPushBusy(false)
    if ('error' in res) {
      setPushNote(pushErrorMessage(res.error))
      return
    }
    save.mutate({ reminders: { ...r, push: true } })
  }

  return (
    <Screen name="reminders" title="Reminders" back="/">
      <p className="muted">A gentle nudge when something new is waiting. If you don’t open the app, they get rarer, then stop.</p>
      <Status loading={settings.isPending} error={settings.error} />
      {r && (
        <section className="card stack">
          <label className="toggle">
            <span>Push notifications</span>
            <input
              type="checkbox"
              checked={r.push}
              disabled={pushBusy}
              aria-describedby={pushNote ? 'push-note' : undefined}
              onChange={(e) => void togglePush(e.target.checked)}
            />
          </label>
          {pushNote && (
            <p id="push-note" className="muted" role="status" data-testid="push-note">
              {pushNote}
            </p>
          )}
          <label className="toggle muted">
            <span>Email (coming later)</span>
            <input type="checkbox" disabled />
          </label>
          <label className="toggle muted">
            <span>Text message (coming later)</span>
            <input type="checkbox" disabled />
          </label>
        </section>
      )}
      {r && (
        <>
          <p className="label">Days</p>
          <div className="row wrap" style={{ gap: 6 }} data-testid="reminder-days">
            {Weekday.options.map((d) => (
              <button
                key={d}
                type="button"
                className="chip"
                aria-pressed={r.days.includes(d)}
                onClick={() =>
                  save.mutate({ reminders: { ...r, days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d] } })
                }
              >
                {d[0].toUpperCase() + d.slice(1)}
              </button>
            ))}
          </div>
          <p className="muted">At {r.time}</p>
        </>
      )}
    </Screen>
  )
}
