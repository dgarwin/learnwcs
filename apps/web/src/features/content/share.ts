// Share a link: the native share sheet where there is one, else copy it.
import { shareWhat, track } from '../../analytics/activity.ts'

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>
  writeText?: (text: string) => Promise<void>
}

const browserEnv = (): ShareEnv => ({
  share: typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (d) => navigator.share(d) : undefined,
  writeText: typeof navigator !== 'undefined' && navigator.clipboard ? (t) => navigator.clipboard.writeText(t) : undefined,
})

export async function shareLink(data: { title: string; text?: string; url: string }, env: ShareEnv = browserEnv()): Promise<ShareOutcome> {
  const out = await shareLinkInner(data, env)
  if (out === 'shared' || out === 'copied') track('share', { what: shareWhat(data.url) })
  return out
}

async function shareLinkInner(data: { title: string; text?: string; url: string }, env: ShareEnv): Promise<ShareOutcome> {
  if (env.share) {
    try {
      await env.share(data)
      return 'shared'
    } catch (e) {
      // The person closed the sheet: that's fine, nothing to say.
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled'
      // Anything else (not allowed here, say): fall back to copying.
    }
  }
  if (env.writeText) {
    try {
      await env.writeText(data.url)
      return 'copied'
    } catch {
      return 'failed'
    }
  }
  return 'failed'
}
