import type { CircuitDoc, DanceMove, ItemDoc, Room, SpriteLook, UserDoc, WithId } from '@8bit/shared'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { useSaveMe, useSetPublic } from '../../data/hooks.ts'
import { DANCE_MOVES, MOVES } from '../../pixel/moves.ts'
import { ROOMS } from '../../pixel/studio.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { itemMeta } from '../content/format.ts'
import { MAX_CATCHPHRASE, MAX_CHAINS, PALETTES, ROOM_LABEL, swatches, type Part } from './look.ts'
import { ChainPicker } from './ChainPicker.tsx'
import { MAX_SOCIAL_LINKS, normalizeLink } from './socials.ts'
import { StudioRoom } from './StudioRoom.tsx'
import { byNewest } from './slots.ts'
import { circuitPublicity, isPublicCircuit, isPublicItem, itemPublicity } from '../content/publicity.ts'
import { plural } from '../ranks/progress.ts'

const MAX_NAME = 40

/**
 * Edit mode of your own studio: the room, the catchphrase, the look and
 * what's public (on the shelf, for anyone). Saves through saveMe and setPublic.
 */

const LINK_HINTS = ['instagram.com/yourname', 'tiktok.com/@yourname', 'youtube.com/@yourname', 'Any other link']

export function StudioEditor({ me, items: all, circuits = [], onDone }: {
  me: WithId<UserDoc>; items: readonly WithId<ItemDoc>[]; circuits?: readonly WithId<CircuitDoc>[]; onDone: () => void
}) {
  // A studio shows drills (and circuits) only.
  const items = all.filter((i) => i.type === 'drill')
  const [room, setRoom] = useState<Room>(me.studio.room)
  const [name, setName] = useState(me.displayName)
  const [catchphrase, setCatchphrase] = useState(me.catchphrase)
  const [look, setLook] = useState<SpriteLook>(() => (me.sprite.chains && me.sprite.chains.length > MAX_CHAINS ? { ...me.sprite, chains: me.sprite.chains.slice(0, MAX_CHAINS) } : me.sprite))
  const [move, setMove] = useState<DanceMove>(me.move ?? 'floss')
  const [links, setLinks] = useState<string[]>(() => [...(me.links ?? []), '', '', '', ''].slice(0, MAX_SOCIAL_LINKS))
  // Public or not, by drill or collection id, as switched here (unsaved).
  const [pub, setPub] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const saveMe = useSaveMe()
  const setPublic = useSetPublic()
  const busy = saveMe.isPending || setPublic.isPending
  const ids = { name: useId(), phrase: useId(), count: useId(), long: useId(), crop: useId() }

  const itemOn = (it: WithId<ItemDoc>) => pub[it.id] ?? isPublicItem(it)
  const circuitOn = (c: WithId<CircuitDoc>) => pub[c.id] ?? isPublicCircuit(c)
  const preview = items.map((i) => ({ ...i, ...itemPublicity(itemOn(i)) }))
  const previewCircuits = circuits.map((c) => ({ ...c, ...circuitPublicity(circuitOn(c)) }))
  const tooLong = catchphrase.length > MAX_CATCHPHRASE
  const badName = !name.trim()
  const linkOk = links.map((l) => !l.trim() || normalizeLink(l) !== null)
  const badLinks = linkOk.some((ok) => !ok)

  async function save() {
    setError(null)
    if (tooLong || badName || badLinks) return
    try {
      await saveMe.mutateAsync({ displayName: name.trim(), studio: { room }, catchphrase: catchphrase.trim(), sprite: look, move, links: [...new Set(links.map(normalizeLink).filter((l): l is string => !!l))] })
      // Collections first: making one public makes its drills public too.
      for (const c of circuits) {
        if (pub[c.id] !== undefined && pub[c.id] !== isPublicCircuit(c)) await setPublic.mutateAsync({ kind: 'circuit', circuit: c, pub: pub[c.id] })
      }
      for (const it of items) {
        if (pub[it.id] !== undefined && pub[it.id] !== isPublicItem(it)) await setPublic.mutateAsync({ kind: 'item', item: it, pub: pub[it.id] })
      }
      onDone()
    } catch {
      setError('That didn’t save. Please try again.')
    }
  }

  return (
    <form
      className="stack studio-editor"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <StudioRoom label="Preview of your studio" room={room} look={look} move={move} catchphrase={catchphrase.trim()} items={preview} circuits={previewCircuits} />

      <div className="field">
        <label className="label" htmlFor={ids.name}>Your name</label>
        <input
          id={ids.name}
          className="input"
          value={name}
          maxLength={MAX_NAME}
          autoComplete="nickname"
          data-testid="edit-name"
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <fieldset className="studio-fieldset">
        <legend className="label">Room</legend>
        <div className="row wrap" style={{ gap: 8 }}>
          {ROOMS.map((r) => (
            <button key={r} type="button" className="chip" aria-pressed={room === r} onClick={() => setRoom(r)}>
              {ROOM_LABEL[r]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="studio-fieldset">
        <legend className="label">Your move</legend>
        <div className="row wrap" style={{ gap: 8 }}>
          {DANCE_MOVES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={move === m} data-testid={`edit-move-${m}`} onClick={() => setMove(m)}>
              {MOVES[m].label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label className="label" htmlFor={ids.phrase}>Catchphrase</label>
        <input
          id={ids.phrase}
          className="input"
          value={catchphrase}
          maxLength={MAX_CATCHPHRASE}
          aria-describedby={ids.count}
          onChange={(e) => setCatchphrase(e.target.value)}
        />
        <span id={ids.count} className="muted studio-count">{catchphrase.length}/{MAX_CATCHPHRASE}</span>
      </div>

      <fieldset className="studio-fieldset stack" style={{ gap: 6 }}>
        <legend className="label">Your social media</legend>
        <small className="muted">Links show in your studio for anyone who visits.</small>
        {links.map((l, i) => (
          <div key={i} className="stack" style={{ gap: 2 }}>
            <input
              className="input"
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={LINK_HINTS[i]}
              aria-label={`Social link ${i + 1}`}
              aria-invalid={!linkOk[i] || undefined}
              value={l}
              maxLength={200}
              data-testid={`edit-link-${i}`}
              onChange={(e) => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {!linkOk[i] && <small className="studio-link-bad" role="alert">That doesn’t look like a link.</small>}
          </div>
        ))}
      </fieldset>

      <fieldset className="studio-fieldset">
        <legend className="label">Look</legend>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="studio-look-preview"><Sprite look={look} pose="dance" size={3} /></div>
          <div className="stack grow">
            {(Object.keys(PALETTES) as Part[]).map((part) => (
              <div key={part} className="stack" style={{ gap: 4 }}>
              <small className="muted" aria-hidden="true">{PALETTES[part].label}</small>
              <div role="group" aria-label={PALETTES[part].label} className="studio-swatches">
                {swatches(part, look[part]).map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className="studio-swatch"
                    aria-label={`${PALETTES[part].label} ${i + 1}`}
                    aria-pressed={look[part].toLowerCase() === c.toLowerCase()}
                    style={{ background: c }}
                    onClick={() => setLook({ ...look, [part]: c })}
                  />
                ))}
              </div>
              </div>
            ))}
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span id={ids.long}>Hair length</span>
          <span role="group" aria-labelledby={ids.long} className="row" style={{ gap: 4 }}>
            {(['Bald', 'Short', 'Long'] as const).map((label) => (
              <button key={label} type="button" className="chip"
                aria-pressed={label === 'Bald' ? !!look.bald : !look.bald && look.hairLong === (label === 'Long')}
                onClick={() => {
                  const { bald: _drop, ...rest } = look
                  setLook(label === 'Bald' ? { ...rest, hairLong: false, bald: true } : { ...rest, hairLong: label === 'Long' })
                }}>
                {label}
              </button>
            ))}
          </span>
        </div>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span id={ids.crop}>Shirt</span>
          <span role="group" aria-labelledby={ids.crop} className="row" style={{ gap: 4 }}>
            {([[false, 'Tee'], [true, 'Crop top']] as const).map(([v, label]) => (
              <button key={label} type="button" className="chip" aria-pressed={(look.crop ?? false) === v}
                onClick={() => setLook(v ? { ...look, crop: true } : (({ crop: _drop, ...rest }) => rest)(look))}>
                {label}
              </button>
            ))}
          </span>
        </div>
        <ChainPicker chains={look.chains ?? []} onChange={(chains) => setLook({ ...look, chains })} />
      </fieldset>

      {(items.length > 0 || circuits.length > 0) && (
        <fieldset className="studio-fieldset" data-testid="studio-public">
          <legend className="label">Public</legend>
          <p className="muted studio-help">Anyone can see what’s public, and it stands on your shelf: a book for a collection, a drill for a drill. The rest is only yours.</p>
          <ul className="list">
            {[...circuits].sort(byNewest).map((c) => (
              <PublicRow key={c.id} title={c.name} meta={plural(c.steps.length, 'drill')} on={circuitOn(c)} onChange={(on) => setPub({ ...pub, [c.id]: on })} />
            ))}
            {[...items].sort(byNewest).map((it) => (
              <PublicRow key={it.id} title={it.title} meta={itemMeta(it)} on={itemOn(it)} onChange={(on) => setPub({ ...pub, [it.id]: on })} />
            ))}
          </ul>
        </fieldset>
      )}

      {error && <p role="alert" className="muted">{error}</p>}
      <Link to={`/library/add?back=${encodeURIComponent(`/s/${me.id}`)}`} className="btn btn-block" data-testid="studio-add">Add a drill</Link>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy || tooLong || badName || badLinks}>
        {busy ? 'Saving…' : 'Save my studio'}
      </button>
      <button type="button" className="btn btn-block" onClick={onDone} disabled={busy}>Cancel</button>
    </form>
  )
}

function PublicRow({ title, meta, on, onChange }: { title: string; meta: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <li>
      <label className="toggle list-row">
        <span className="stack grow" style={{ gap: 0 }}>
          <b className="studio-row-title">{title}</b>
          <span className="muted studio-row-meta">{meta}</span>
        </span>
        <input type="checkbox" aria-label={`Make ${title} public`} checked={on} onChange={(e) => onChange(e.target.checked)} />
      </label>
    </li>
  )
}
