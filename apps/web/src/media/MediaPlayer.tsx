// <MediaPlayer item />: plays one library item in the content view (S7).
// YouTube, Spotify and Apple Music play in a sandboxed, lazy-loaded iframe;
// Instagram is a link-out card; notes and drills show their text.
import type { ItemDoc } from '@8bit/shared'
import { formatDuration, matchUrl, type ProviderMatch } from './embed.ts'
import './media.css'

interface FrameSpec {
  allow: string
  sandbox: string
  /** CSS aspect-ratio, or a fixed height in px. */
  aspect?: string
  height?: number
}

// Each provider's own recommended `allow` list, inside a sandbox that keeps the
// embed off our origin's top window. YouTube needs a referrer to play.
const SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'

function frameSpec(m: Exclude<ProviderMatch, { provider: 'instagram' }>): FrameSpec {
  switch (m.provider) {
    case 'youtube':
      return {
        allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen',
        sandbox: SANDBOX,
        aspect: m.kind === 'short' ? '9 / 16' : '16 / 9',
      }
    case 'spotify':
      return {
        allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
        sandbox: SANDBOX,
        height: m.kind === 'track' || m.kind === 'episode' ? 152 : 352,
      }
    case 'apple':
      return {
        allow: 'autoplay *; encrypted-media *; fullscreen *; clipboard-write',
        sandbox: `${SANDBOX} allow-forms allow-storage-access-by-user-activation allow-top-navigation-by-user-activation`,
        height: m.type === 'song' ? 175 : m.type === 'video' ? 260 : 450,
      }
  }
}

const PROVIDER_NAME = { youtube: 'YouTube', spotify: 'Spotify', apple: 'Apple Music', instagram: 'Instagram', web: 'the web' } as const

/**
 * `showTitle={false}` when the screen already shows the title next to the
 * player (the content view does), so it is not read out twice.
 */
export function MediaPlayer({ item, showTitle = true }: { item: ItemDoc; showTitle?: boolean }) {
  const match = matchUrl(item.url)

  if (match && match.provider !== 'instagram') {
    const spec = frameSpec(match)
    return (
      <figure className={`media media-${match.provider}`} data-testid={`media-${match.provider}`}>
        <iframe
          className={`media-frame${match.provider === 'youtube' && match.kind === 'short' ? ' is-tall' : ''}`}
          src={match.embedUrl}
          title={`${item.title} (${PROVIDER_NAME[match.provider]})`}
          loading="lazy"
          allow={spec.allow}
          sandbox={spec.sandbox}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          style={spec.aspect ? { aspectRatio: spec.aspect } : { height: spec.height }}
        />
        {showTitle && <figcaption className="media-caption">{item.title}</figcaption>}
      </figure>
    )
  }

  if (match?.provider === 'instagram' || (item.provider === 'instagram' && item.url)) {
    return (
      <div className="media media-linkout card" data-testid="media-instagram">
        {item.thumb && <img className="media-thumb" src={item.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />}
        {showTitle && <p className="media-title">{item.title}</p>}
        <a className="btn btn-block media-out" href={match?.url ?? item.url} target="_blank" rel="noopener noreferrer">
          Open in Instagram <span aria-hidden="true">↗</span>
        </a>
      </div>
    )
  }

  if (item.type === 'drill') {
    return (
      <div className="media media-text card" data-testid="media-drill">
        {showTitle && <p className="media-title">{item.title}</p>}
        {item.text && <p className="media-body">{item.text}</p>}
        {item.durationSec !== undefined && (
          <p className="media-duration" aria-label={`Duration ${formatDuration(item.durationSec)}`}>
            <span aria-hidden="true">⏱</span> {formatDuration(item.durationSec)}
          </p>
        )}
      </div>
    )
  }

  // Notes, and any other link we can't embed: the text, plus a plain link out.
  return (
    <div className="media media-text card" data-testid={item.type === 'note' ? 'media-note' : 'media-link'}>
      {showTitle && <p className="media-title">{item.title}</p>}
      {item.text && <p className="media-body">{item.text}</p>}
      {item.url && (
        <a className="btn btn-block media-out" href={item.url} target="_blank" rel="noopener noreferrer">
          Open link <span aria-hidden="true">↗</span>
        </a>
      )}
    </div>
  )
}
