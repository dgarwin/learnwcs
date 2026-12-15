// Sharing a dance card (S8): the phone's share sheet with the card picture
// (prefetched by prefetchCard so Safari still counts it as the tap), else the
// share sheet with just the link, else the link copied to the clipboard.
import { profileUrl } from '@8bit/shared'
import { PUBLIC_ORIGIN, prefetchCard } from '../../share/index.ts'

/** The link a dance card's QR code holds: profileUrl on the public site. */
export const cardLink = (handle: string) => profileUrl(PUBLIC_ORIGIN, handle)
/** The link as printed on the card, without the scheme. */
export const cardLinkText = (handle: string) => cardLink(handle).replace(/^https?:\/\//, '')

export type CardShareOutcome = 'shared' | 'shared-link' | 'copied' | 'cancelled' | 'failed'

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  copy?: (text: string) => Promise<void>
  picture?: (handle: string) => Promise<File | undefined>
}

function browserEnv(): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  return {
    share: nav?.share ? (d) => nav.share(d) : undefined,
    canShare: nav?.canShare ? (d) => nav.canShare(d) : undefined,
    copy: nav?.clipboard?.writeText ? (t) => nav.clipboard.writeText(t) : undefined,
    picture: prefetchCard,
  }
}

const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === 'AbortError'

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** A picture is only worth sharing if it really is a PNG (not, say, an error page). */
export async function isPng(f: Blob | undefined): Promise<boolean> {
  if (!f || f.size < 8) return false
  try {
    const head = new Uint8Array(await f.slice(0, 8).arrayBuffer())
    return PNG_MAGIC.every((b, i) => head[i] === b)
  } catch {
    return false
  }
}

export async function shareMyCard(handle: string, env: ShareEnv = browserEnv()): Promise<CardShareOutcome> {
  const url = cardLink(handle)
  const data: ShareData = { title: '8 Bit WCS', text: 'Add me on 8 Bit WCS', url }
  const file = await env.picture?.(handle).catch(() => undefined)
  try {
    if (env.share) {
      if (file && (await isPng(file)) && env.canShare?.({ files: [file] })) {
        await env.share({ ...data, files: [file] })
        return 'shared'
      }
      await env.share(data)
      return 'shared-link'
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled'
    // Not allowed here (a desktop browser, an iframe): copy the link instead.
  }
  try {
    if (!env.copy) return 'failed'
    await env.copy(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
