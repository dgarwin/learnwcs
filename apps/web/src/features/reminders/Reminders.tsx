import { Weekday } from '@8bit/shared'
import { useSaveSettings, useSettings } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'

/** S25. Reminders: push on or off, days, time. Email and text come later. */
export function Reminders() {
  const settings = useSettings()
  const save = useSaveSettings()
  const r = settings.data?.reminders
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
              onChange={(e) => save.mutate({ reminders: { ...r, push: e.target.checked } })}
            />
          </label>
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
