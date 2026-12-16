import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { eventTime, type NearbyPerson } from '@8bit/shared'
import { useFriends, useNearby, useSetNearby, useSinceLastTime } from '../../data/hooks.ts'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Screen, Status } from '../../ui/Screen.tsx'
import { currentPosition, errorText, useEventNight, useWorldEvents, type WorldEvent } from './data.ts'
import { clock, duration, nextDay, useNow, when } from './format.ts'
import { AddButton, CheckinButtons, PersonRow, PokeButton } from './parts.tsx'
import { BlockButton } from '../block/BlockButton.tsx' // WS-LAUNCH
import { useBlocked } from '../block/hooks.ts' // WS-LAUNCH

const TABS = [
  { id: 'nearby', label: 'Nearby' },
  { id: 'tonight', label: 'Tonight' },
  { id: 'new', label: 'New' },
] as const
type Tab = (typeof TABS)[number]['id']

/** S12. Find others: Nearby, Tonight and New. */
export function FindOthers() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'nearby'
  const now = useNow()
  const world = useWorldEvents(now)
  return (
    <Screen name="find" title="Find others" action={<Link to="/scan" className="btn">Scan a code</Link>}>
      <div className="seg" role="tablist" aria-label="Find others">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className="seg-tab"
            onClick={() => setParams(t.id === 'nearby' ? {} : { tab: t.id }, { replace: true })}
          >
            {t.label}
          </button>
        ))}
      </div>
      <section id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="stack" style={{ gap: 14 }}>
        {tab === 'nearby' && <NearbyPanel now={now} events={world.events} />}
        {tab === 'tonight' && <TonightPanel now={now} world={world} />}
        {tab === 'new' && <NewPanel />}
      </section>
    </Screen>
  )
}

const WHERE: Record<NearbyPerson['where'], string> = { here: 'HERE NOW', event: 'HERE NOW', close: 'CLOSE BY' }

function NearbyPanel({ now, events }: { now: Date; events: WorldEvent[] }) {
  const nearby = useNearby()
  const set = useSetNearby()
  const [problem, setProblem] = useState<string | null>(null)
  const on = !!nearby.data?.on
  const left = nearby.data?.expiresAt ? Date.parse(nearby.data.expiresAt) - now.getTime() : 0
  const atEvent = events.find((e) => e.occ)

  async function toggle() {
    setProblem(null)
    try {
      if (on) {
        // Turning off needs no location: the body's numbers are placeholders the api ignores.
        await set.mutateAsync({ lat: 0, lng: 0, on: false })
        return
      }
      // The only place the location is asked for: this tap.
      const { lat, lng } = await currentPosition()
      await set.mutateAsync({ lat, lng, on: true })
    } catch (e) {
      setProblem(errorText(e))
    }
  }

  const blocked = useBlocked() // WS-LAUNCH
  const people = blocked.visible(nearby.data?.people, (p) => p.uid)
  const groups = (['here', 'close'] as const).map((g) => ({
    g, list: people.filter((p) => (g === 'here' ? p.where !== 'close' : p.where === 'close')),
  })).filter((x) => x.list.length)

  return (
    <>
      <div className={on ? 'share-card is-on' : 'share-card'} data-testid="share-card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="stack" style={{ gap: 0 }}>
            {atEvent && <span className="kicker kicker-teal">Tonight: {atEvent.event.name}</span>}
            <b style={{ fontSize: 17 }} id="share-label">Share my studio nearby</b>
          </div>
          <button
            type="button"
            role="switch"
            className="switch"
            aria-checked={on}
            aria-labelledby="share-label"
            disabled={set.isPending || nearby.isPending}
            onClick={toggle}
            data-testid="nearby-switch"
          >
            <span className="switch-track"><span className="switch-knob" /></span>
          </button>
        </div>
        {on ? (
          <p data-testid="nearby-countdown">
            Only people around here with it on can see you, as “nearby”, never where exactly. We keep an area about 1 km wide.
            It turns itself off in <b style={{ color: 'var(--chalk)' }}>{duration(left)}</b>.
          </p>
        ) : (
          <p>
            Turn it on at a dance to see who else here has it on. We ask for your location once, on that tap, and keep only an
            area about 1 km wide (never where exactly) for 3 hours, then it turns off by itself.
          </p>
        )}
        {problem && <p role="alert" className="notice" data-tone="warn">{problem}</p>}
      </div>

      {nearby.isError && <Status error={nearby.error} />}
      {on && groups.length === 0 && (
        <p className="muted" data-testid="nearby-empty">No one else around here is sharing yet. Say hi in person, they might turn it on.</p>
      )}
      {on && groups.map(({ g, list }) => (
        <div key={g} className="stack" style={{ gap: 8 }}>
          <h2 className="kicker">{WHERE[g]} · {list.length} sharing</h2>
          <ul className="people" data-testid="nearby-list">
            {list.map((p) => (
              <PersonRow
                key={p.uid}
                testid={`nearby-${p.handle}`}
                look={p.sprite}
                name={p.displayName}
                line={p.catchphrase ? `“${p.catchphrase}”` : p.isFriend ? 'Friend' : 'Nearby'}
                action={
                  <span className="person-actions">
                    {p.isFriend
                      ? <PokeButton to={p.uid} name={p.displayName} eventId={atEvent?.event.id} />
                      : <AddButton handle={p.handle} name={p.displayName} />}
                    <BlockButton uid={p.uid} name={p.displayName} compact />
                  </span>
                }
              />
            ))}
          </ul>
        </div>
      ))}
      {events.filter((e) => e.occ).map((e) => <FriendsTonight key={e.event.id} we={e} />)}
    </>
  )
}

/** Friends checked in at an event tonight, with a poke for each. */
function FriendsTonight({ we, showEmpty }: { we: WorldEvent; showEmpty?: boolean }) {
  const night = useEventNight(we.event.id)
  const friends = useFriends()
  const byId = new Map((friends.data ?? []).map((f) => [f.id, f]))
  const blocked = useBlocked() // WS-LAUNCH
  const list = (night.data?.friends ?? []).filter((f) => byId.has(f.uid) && !blocked.isBlocked(f.uid))
  if (!list.length) return showEmpty ? <p className="muted">None of your friends have checked in yet.</p> : null
  return (
    <div className="stack" style={{ gap: 8 }}>
      <h3 className="kicker">Friends tonight · {we.event.name}</h3>
      <ul className="people">
        {list.map((f) => {
          const u = byId.get(f.uid)!
          return (
            <PersonRow
              key={f.uid}
              look={u.sprite}
              name={u.displayName}
              line={f.status === 'here' ? `At ${we.event.name}` : 'Dancing from home'}
              action={<PokeButton to={f.uid} name={u.displayName} eventId={we.event.id} label={f.status === 'home' ? 'Poke: come!' : 'Poke'} />}
            />
          )
        })}
      </ul>
    </div>
  )
}

function TonightPanel({ now, world }: { now: Date; world: ReturnType<typeof useWorldEvents> }) {
  const tonight = world.events.filter((e) => e.occ)
  const later = world.events.filter((e) => !e.occ)
  return (
    <>
      <Status loading={world.isPending} error={world.error} />
      {!world.isPending && tonight.length === 0 && (
        <div className="stack" style={{ gap: 12 }} data-testid="tonight-empty">
          <p className="muted" style={{ margin: 0 }}>No dances on tonight in your world. Practice a minute at home, or see what’s coming up.</p>
          <Link to="/train" className="btn btn-primary btn-block">Do a quick drill</Link>
        </div>
      )}
      {tonight.map((we) => <TonightEvent key={we.event.id} we={we} now={now} />)}
      {later.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h2 className="kicker">Coming up</h2>
          <ul className="list">
            {later.map(({ event: e }) => {
              const next = nextDay(e.schedule, eventTime.weekday(now.toLocaleDateString('en-CA', { timeZone: e.tz })))
              return (
                <li key={e.id}>
                  <Link to={`/e/${e.id}`} className="list-row">
                    <Sprite look={e.sprite} height={44} />
                    <span className="person-text">
                      <b>{e.name}</b>
                      <span>{next ? `${next} at ${clock(e.startTime)}` : when(e)}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}

function TonightEvent({ we, now }: { we: WorldEvent; now: Date }) {
  const night = useEventNight(we.event.id)
  const e = we.event
  const started = we.occ!.start.getTime() <= now.getTime()
  return (
    <article className={started ? 'event-card is-on' : 'event-card'} data-testid={`tonight-${e.id}`}>
      <Link to={`/e/${e.id}`} className="event-title">
        <Sprite look={e.sprite} height={50} />
        <span className="person-text">
          <span className={started ? 'kicker kicker-coral' : 'kicker'}>{started ? 'On now' : `Tonight at ${clock(e.startTime)}`}</span>
          <b style={{ fontSize: 18 }}>{e.name}</b>
          <span>{clock(e.startTime)} to {clock(e.endTime)} · {e.venue}</span>
        </span>
      </Link>
      <CheckinButtons eventId={e.id} eventName={e.name} mine={night.data?.mine ?? null} />
      <FriendsTonight we={we} showEmpty />
    </article>
  )
}

function NewPanel() {
  const feed = useSinceLastTime()
  const blocked = useBlocked() // WS-LAUNCH
  const entries = feed.data && blocked.visible(feed.data, (e) => (e.who.ref.kind === 'user' ? e.who.ref.id : null))
  return (
    <>
      <Status loading={feed.isPending} error={feed.error} />
      {entries?.length === 0 && <p className="muted">Nothing new since last time. Swap codes with someone at your next dance.</p>}
      <ul className="list" data-testid="new-list">
        {entries?.map((e) => (
          <li key={e.id}>
            <Link to={e.href} className="list-row">
              <Sprite look={e.who.sprite} height={44} />
              <span className="grow"><b>{e.who.name}</b> {e.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
