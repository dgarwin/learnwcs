// A drill's video: YouTube plays here, in a sandboxed, lazy-loaded iframe;
// Instagram (which can't be embedded) is a button that opens it there. A drill
// with no video yet says so, and its owner gets a link to add one.
import { Link } from 'react-router'
import type { DrillVideo } from './video.ts'
import './media.css'

// YouTube's own `allow` list, inside a sandbox that keeps the embed off our window.
const ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen'
const SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'

export function DrillVideoView({ video, title, editHref }: { video: DrillVideo | null; title: string; editHref?: string | null }) {
  if (video?.provider === 'youtube') {
    return (
      <figure className="media" data-testid="drill-video" data-provider="youtube">
        <iframe
          className={`media-frame${video.kind === 'short' ? ' is-tall' : ''}`}
          src={video.embedUrl}
          title={`${title} (video)`}
          loading="lazy"
          allow={ALLOW}
          sandbox={SANDBOX}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          style={{ aspectRatio: video.kind === 'short' ? '9 / 16' : '16 / 9' }}
        />
      </figure>
    )
  }
  if (video?.provider === 'instagram') {
    return (
      <div className="media media-linkout card" data-testid="drill-video" data-provider="instagram">
        <p className="muted media-note">Instagram videos play in Instagram.</p>
        <a className="btn btn-block" href={video.url} target="_blank" rel="noopener noreferrer">
          Watch on Instagram <span aria-hidden="true">↗</span>
        </a>
      </div>
    )
  }
  return (
    <div className="media media-none card" data-testid="drill-video" data-provider="none">
      <p className="muted media-note">No video for this drill yet.</p>
      {editHref && <Link to={editHref} className="btn btn-block">Add a video</Link>}
    </div>
  )
}
