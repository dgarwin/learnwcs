// A drill's link, shown as fully as the site allows (video.ts decides):
//  - the site's own player or preview, in a sandboxed, lazy-loaded iframe;
//  - a video, photo or sound file in the app's own player;
//  - otherwise a card that opens the link.
// Under a player there's always a way to open it on its site, for when the
// site won't play here (a private Drive file, say). A drill with no link yet
// says so, and its owner gets a link to add one.
import { TUTORIAL_CLIPS } from '@8bit/shared'
import { useState } from 'react'
import { Link } from 'react-router'
import type { DrillVideo } from './video.ts'
import './media.css'

// The players' own `allow` list, inside a sandbox that keeps the embed off our window.
const ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen'
const SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'
const ASPECT = { wide: '16 / 9', tall: '9 / 16', page: '3 / 4', player: '4 / 3' } as const

function OpenOn({ video, block }: { video: DrillVideo; block?: boolean }) {
  return (
    <a className={block ? 'btn btn-block' : 'media-open'} href={video.url} target="_blank" rel="noopener noreferrer" data-testid="drill-video-open">
      Open in {video.site} <span aria-hidden="true">↗</span>
    </a>
  )
}

export function DrillVideoView({ video, title, editHref }: { video: DrillVideo | null; title: string; editHref?: string | null }) {
  const [broken, setBroken] = useState(false)
  if (video?.embedUrl) {
    return (
      <figure className="media" data-testid="drill-video" data-provider={video.provider}>
        <iframe
          className={`media-frame${video.shape === 'tall' ? ' is-tall' : ''}`}
          src={video.embedUrl}
          title={`${title} (${video.label.toLowerCase()})`}
          loading="lazy"
          allow={ALLOW}
          sandbox={SANDBOX}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          style={{ aspectRatio: ASPECT[video.shape] }}
        />
        {video.provider !== 'youtube' && <figcaption><OpenOn video={video} /></figcaption>}
      </figure>
    )
  }
  if (video?.file && !broken) {
    const fail = () => setBroken(true)
    const ours = video.url.startsWith(TUTORIAL_CLIPS)
    return (
      <figure className="media" data-testid="drill-video" data-provider={video.provider} data-file={video.file}>
        {video.file === 'video' && (ours
          // The app's own how-to clips: served with the app, silent, on a loop, from when you tap play.
          ? <video className="media-frame media-file" src={new URL(video.url).pathname} poster={new URL(video.url).pathname.replace(/\.mp4$/, '.webp')} controls muted loop playsInline preload="metadata" onError={fail} aria-label={`${title} (video)`} />
          : <video className="media-frame media-file" src={video.url} controls playsInline preload="metadata" onError={fail} aria-label={`${title} (video)`} />
        )}
        {video.file === 'image' && (
          <img className="media-frame media-file" src={video.url} alt={`${title} (photo)`} loading="lazy" referrerPolicy="no-referrer" onError={fail} />
        )}
        {video.file === 'audio' && <audio className="media-audio" src={video.url} controls preload="metadata" onError={fail} aria-label={`${title} (sound)`} />}
        {!ours && <figcaption><OpenOn video={video} /></figcaption>}
      </figure>
    )
  }
  if (video) {
    return (
      <div className="media media-linkout card" data-testid="drill-video" data-provider={video.provider}>
        <p className="muted media-note">
          {broken ? `That ${video.label.toLowerCase()} won’t play here.` : video.provider === 'photos' ? 'Google Photos albums open in Google Photos.' : `A link to ${video.site}.`}
        </p>
        <OpenOn video={video} block />
      </div>
    )
  }
  return (
    <div className="media media-none card" data-testid="drill-video" data-provider="none">
      <p className="muted media-note">No video or link for this drill yet.</p>
      {editHref && <Link to={editHref} className="btn btn-block">Add a link</Link>}
    </div>
  )
}
