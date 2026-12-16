import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { QrCode } from '../share/QrCode.tsx'
import type { BoardRow } from '@8bit/shared'
import { useLeaderboard, useMe, useMyStats } from '../../data/hooks.ts'
import { MovingSprite } from '../../pixel/MovingSprite.tsx'
import { profileLink } from '../../share/index.ts'
import { boardImageUrl } from '../../share/index.ts'
import { Screen } from '../../ui/Screen.tsx'
import { Podium } from './parts.tsx'
import { useShareBoardKey } from '../block/hooks.ts' // WS-LAUNCH
import { useToday } from './useToday.ts'
import { BOARD_TABS, calendar, monthName, monthStats, plural, sceneLabel, scopeOf, splitBoard, tabOf, type BoardTab } from './progress.ts'
import { ME_HEADLINE, meCardFile, type MeCardData } from './meCard.ts'
import { Icon } from '../../pixel/icons.tsx'
import { OUTCOME_TEXT, boardLink, prepareBoard, shareBoardPicture, type BoardShareOutcome, type BoardShareTarget } from './share.ts'
import './ranks.css'

/**
 * S24 Share your board (ShareBoard.dc.html). The picture is the og service's
 * story-size board (WS-OG), fetched as the screen opens. Share opens the
 * phone's share sheet with the picture and link (Save Image is in the sheet);
 * where the browser can't share, the link is copied.
 */
export function ShareBoard() {
  const [params, setParams] = useSearchParams()
  const isMe = params.get('board') === 'me'
  const tab = tabOf(params.get('board'))
  const me = useMe()
  const scene = me.data?.homeScene
  const scope = scopeOf(tab, scene)
  // WS-LAUNCH: the friends board picture is addressed by an opaque share id, never the uid.
  const shareKey = useShareBoardKey(!!me.data && scope === 'friends')
  const boardId = scope === 'friends' ? shareKey.data : me.data?.id
  const target: BoardShareTarget | null = me.data && boardId ? { scope, uid: boardId, handle: me.data.handle } : null
  const image = target ? boardImageUrl(scope, { uid: target.uid, size: 'story' }) : null
  const [broken, setBroken] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<BoardShareOutcome | null>(null)

  const uid = boardId
  const handle = me.data?.handle
  useEffect(() => {
    if (uid) void prepareBoard({ scope, uid, handle })
  }, [scope, uid, handle])

  const pick = (t: BoardTab | 'me') => setParams(t === 'friends' ? {} : { board: t }, { replace: true })
  const tabs = (
    <div className="rk-tabs rk-tabs-4" role="group" aria-label="Which board">
      <button type="button" className="rk-tab" aria-pressed={isMe} onClick={() => pick('me')} data-testid="share-tab-me">Me</button>
      {BOARD_TABS.map((t) => (
        <button key={t} type="button" className="rk-tab" aria-pressed={!isMe && t === tab} onClick={() => pick(t)}>
          {label(t)}
        </button>
      ))}
    </div>
  )
  if (isMe) {
    return (
      <Screen name="share" title="Share your board" back="/ranks">
        {tabs}
        <MeShare />
      </Screen>
    )
  }
  function label(t: BoardTab) {
    return t === 'friends' ? 'Friends' : t === 'scene' ? sceneLabel(scene) : 'Global'
  }
  const run = async (fn: typeof shareBoardPicture) => {
    if (!target) return
    setOutcome(null)
    setOutcome(await fn(target))
  }

  return (
    <Screen name="share" title="Share your board" back={`/ranks?board=${tab}`}>
      {tabs}
      <figure className="rk-card-frame" data-testid="share-preview">
        {image && broken !== image ? (
          <img
            src={image}
            width={280}
            height={498}
            className="rk-card-img"
            alt={`The ${label(tab)} board as a story picture: training days in the last 4 weeks`}
            onError={() => setBroken(image)}
            data-testid="share-image"
          />
        ) : (
          <BoardCard tab={tab} scene={scene} meId={me.data?.id} link={target ? boardLink(target) : ''} />
        )}
      </figure>
      <p className="rk-outcome" role="status" data-testid="share-outcome">{outcome ? OUTCOME_TEXT[outcome] : ''}</p>
      <div className="row share-buttons">
          <button type="button" className="btn btn-primary grow share-sheet" disabled={!target} onClick={() => void run(shareBoardPicture)} data-testid="share-sheet">
          <Icon name="share" size={18} />
          Share
        </button>
          {image ? (
            <a className="btn grow" href={image} download={`8bitwcs-board-${tab}.png`} data-testid="share-save">Save image</a>
          ) : (
            <button type="button" className="btn grow" disabled>Save image</button>
          )}
        </div>
    </Screen>
  )
}

/** The board drawn in the page, used when the picture can't load (offline, or no og service in dev). */
function BoardCard({ tab, scene, meId, link }: { tab: BoardTab; scene?: string; meId?: string; link: string }) {
  const board = useLeaderboard(scopeOf(tab, scene))
  const day = useToday()
  const ranked: BoardRow[] = board.data ? splitBoard(board.data.rows).ranked : []
  const total = ranked.reduce((n, r) => n + r.days28, 0)
  const who = tab === 'friends' ? 'Our crew' : tab === 'scene' ? `The ${sceneLabel(scene)} scene` : '8 Bit WCS dancers'
  return (
    <div className="rk-card" data-testid="share-card">
      <span className="rk-card-kicker">8 BIT WCS · {monthName(day)}</span>
      <span className="rk-card-head">{who} trained {plural(total, 'day')} in the last 4 weeks</span>
      <Podium rows={ranked} meId={meId} size={38} />
      <ol className="rk-card-rest">
        {ranked.slice(3, 6).map((r, i) => <li key={r.uid}>{i + 4} · {r.displayName} · {plural(r.days28, 'day')}</li>)}
      </ol>
      <span className="grow" />
      <span className="rk-card-join">{tab === 'friends' ? 'Join our crew' : 'Come dance with us'}<br /><b>{link.replace(/^https?:\/\//, '')}</b></span>
    </div>
  )
}

type Outcome = BoardShareOutcome

/** "Me": your own days and minutes, as a picture drawn here, for your story or to save. */
function MeShare() {
  const me = useMe()
  const progress = useMyStats()
  const day = useToday()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [saved, setSaved] = useState(false)
  const week = progress.data ? calendar(progress.data.days, day).at(-1) : undefined
  const month = monthStats(progress.data?.days ?? {}, day)
  const data: MeCardData | null = me.data
    ? {
        name: me.data.displayName,
        look: me.data.sprite,
        days: month.days,
        minutes: month.minutes,
        weekMinutes: week?.minutes ?? 0,
        month: monthName(day),
        link: profileLink(me.data.handle),
      }
    : null
  const key = data ? JSON.stringify(data) : ''

  // Draw the picture as the screen opens, so the share sheet can open straight from the tap.
  useEffect(() => {
    if (!key) return
    let live = true
    void meCardFile(JSON.parse(key) as MeCardData).then((f) => live && setFile(f))
    return () => {
      live = false
    }
  }, [key])

  // The preview is the picture itself, so what you see is exactly what gets shared and saved.
  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl)
  }, [fileUrl])

  const share = async (withPicture: boolean) => {
    if (!data) return
    setOutcome(null)
    setSaved(false)
    const nav = typeof navigator === 'undefined' ? undefined : navigator
    const text = `${ME_HEADLINE(data)} on 8 Bit WCS. Practice with me!`
    if (nav?.share) {
      try {
        if (withPicture && file && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], title: '8 Bit WCS', text, url: data.link })
        else await nav.share({ title: '8 Bit WCS', text, url: data.link })
        return setOutcome('shared')
      } catch (e) {
        if ((e as { name?: string } | null)?.name === 'AbortError') return setOutcome('cancelled')
      }
    }
    try {
      await nav?.clipboard?.writeText(data.link)
      setOutcome('copied')
    } catch {
      setOutcome('failed')
    }
  }

  const save = () => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setSaved(true)
  }

  return (
    <>
      <figure className="rk-card-frame" data-testid="share-preview">
        {fileUrl ? (
          <img src={fileUrl} width={280} height={498} className="rk-card-img" alt={data ? `${ME_HEADLINE(data)}: my practice as a story picture` : ''} data-testid="share-image" />
        ) : (
        <div className="rk-card rk-card-me" data-testid="share-card-me">
          <span className="rk-card-kicker">8 BIT WCS · {monthName(day)}</span>
          <span className="rk-card-head">{data ? ME_HEADLINE(data) : ''}</span>
          <span className="rk-me-dancer">
            <MovingSprite look={me.data?.sprite} move={me.data?.move} size={3} />
            <b>{me.data?.displayName}</b>
          </span>
          <span className="rk-stats" data-testid="share-me-stats">
            <span className="rk-stat"><b>{data?.days ?? 0}</b><span>days this month</span></span>
            <span className="rk-stat"><b>{data?.minutes ?? 0}</b><span>min this month</span></span>
            <span className="rk-stat"><b>{data?.weekMinutes ?? 0}</b><span>min this week</span></span>
          </span>
          <span className="grow" />
          <span className="rk-card-join row">
            {data && <QrCode text={data.link} size={60} label="QR code for my link" />}
            <span>Practice with me<br /><b>{data?.link.replace(/^https?:\/\//, '')}</b></span>
          </span>
        </div>
        )}
      </figure>
      <p className="rk-outcome" role="status" data-testid="share-outcome">{saved ? 'Saved. Look in your photos or downloads.' : outcome ? OUTCOME_TEXT[outcome] : ''}</p>
        <div className="row share-buttons">
          <button type="button" className="btn btn-primary grow share-sheet" disabled={!data} onClick={() => void share(true)} data-testid="share-sheet">
          <Icon name="share" size={18} />
          Share
        </button>
          <button type="button" className="btn grow" disabled={!file} onClick={save} data-testid="share-save">Save image</button>
        </div>
    </>
  )
}
