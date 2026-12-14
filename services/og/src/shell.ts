// The app's index.html, fetched from Hosting and kept for a minute. Hosting
// serves "/" as a static file (static files win over rewrites), so this never
// loops back into the og service.
export type ShellSource = () => Promise<string | undefined>

export function fetchShell(url: string, opts: { ttlMs?: number; fetch?: typeof fetch; now?: () => number } = {}): ShellSource {
  const ttl = opts.ttlMs ?? 60_000
  const doFetch = opts.fetch ?? fetch
  const now = opts.now ?? Date.now
  let cached: { html: string; at: number } | undefined
  let inflight: Promise<string | undefined> | undefined
  return async () => {
    if (cached && now() - cached.at < ttl) return cached.html
    inflight ??= (async () => {
      try {
        const res = await doFetch(url, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(3000) })
        const html = res.ok ? await res.text() : ''
        if (/<div id="root">/.test(html)) cached = { html, at: now() }
      } catch {
        // Keep serving the last good copy, if any.
      }
      return cached?.html
    })().finally(() => {
      inflight = undefined
    })
    return inflight
  }
}
