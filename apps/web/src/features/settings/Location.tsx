// /settings/location: your home scene, which picks your city's leaderboard.
// Choose one of the scenes we know a dance in, or let the phone say where you
// are, once (the nearest dance joins your map; where you are isn't kept).
import { useState } from 'react'
import { useFindLocalDance, useMe, useSaveMe, useScenes } from '../../data/hooks.ts'
import { Screen, Status } from '../../ui/Screen.tsx'
import { sceneLabel } from '../ranks/progress.ts'
import { currentPosition } from '../social/data.ts'
import '../block/block.css'

export function Location() {
  const me = useMe()
  const scenes = useScenes()
  const save = useSaveMe()
  const find = useFindLocalDance()
  const [note, setNote] = useState<string | null>(null)
  const current = me.data?.homeScene
  const list = [...new Set([...(scenes.data ?? []), ...(current ? [current] : [])])].sort()

  const pick = (scene: string) => {
    if (scene === current) return
    setNote(null)
    save.mutate({ homeScene: scene }, {
      onSuccess: () => setNote(`Home is ${sceneLabel(scene)} now. Its leaderboard is yours.`),
      onError: () => setNote('That didn’t save. Try again in a moment.'),
    })
  }
  const nearMe = async () => {
    setNote(null)
    try {
      const res = await find.mutateAsync(await currentPosition())
      setNote(res.found && res.scene
        ? `Home is ${sceneLabel(res.scene)} now, and ${res.found.event.name} is on your map.`
        : res.nearest
          ? `No dance we know of near you. The closest is ${res.nearest.name}, ${res.nearest.km.toLocaleString()} km away. Pick a scene instead.`
          : 'We don’t know any dances near you yet. Pick a scene instead.')
    } catch (e) {
      setNote(e instanceof Error && e.message ? e.message : 'We couldn’t find your location just now. Try again in a moment.')
    }
  }

  return (
    <Screen name="settings-location" title="Location" back="/settings">
      <p className="muted">Your home scene. It picks the city leaderboard you’re on.</p>
      <Status loading={me.isPending || scenes.isPending} error={me.error ?? scenes.error} />
      {me.data && (
        <ul className="list lx-menu" role="radiogroup" aria-label="Home scene" data-testid="scene-list">
          {list.map((s) => (
            <li key={s}>
              <button
                type="button"
                role="radio"
                aria-checked={s === current}
                className="list-row"
                style={{ width: '100%', textAlign: 'left' }}
                disabled={save.isPending}
                onClick={() => pick(s)}
                data-testid={`scene-${s}`}
              >
                <b className="grow">{sceneLabel(s)}</b>
                {s === current && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-block" onClick={() => void nearMe()} disabled={find.isPending} data-testid="location-near-me">
        {find.isPending ? 'Looking…' : 'Use my location'}
      </button>
      <small className="muted">We ask the phone once, to find the nearest dance. We don’t keep where you are.</small>
      <p role="status" className="muted" data-testid="location-note">{note}</p>
    </Screen>
  )
}
