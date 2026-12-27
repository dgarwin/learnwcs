// Open Graph pages. The tags go into the app's own index.html (the "shell"),
// so a link unfurler reads real tags and a person's browser boots the app on
// the same URL. Every value is HTML-escaped.

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export interface OgTags {
  title: string
  description: string
  /** Absolute URL of the page (the canonical public URL). */
  url: string
  /** Absolute URL of a 1200×630 PNG. */
  image: string
  imageAlt: string
  type?: 'website' | 'profile'
}

export function ogTags(t: OgTags): string {
  const meta = (attr: 'property' | 'name', key: string, value: string) => `<meta ${attr}="${key}" content="${esc(value)}" />`
  return [
    `<title>${esc(t.title)}</title>`,
    meta('name', 'description', t.description),
    `<link rel="canonical" href="${esc(t.url)}" />`,
    meta('property', 'og:site_name', 'WCS Trainer'),
    meta('property', 'og:type', t.type ?? 'website'),
    meta('property', 'og:title', t.title),
    meta('property', 'og:description', t.description),
    meta('property', 'og:url', t.url),
    meta('property', 'og:image', t.image),
    meta('property', 'og:image:type', 'image/png'),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', t.imageAlt),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', t.title),
    meta('name', 'twitter:description', t.description),
    meta('name', 'twitter:image', t.image),
    meta('name', 'twitter:image:alt', t.imageAlt),
  ].join('\n    ')
}

/**
 * The shell with our tags in place of its own title and description, placed
 * right after <meta charset> so unfurlers that read only the start see them.
 */
export function injectTags(shell: string, tags: string): string {
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/i, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/i, '')
    .replace(/<meta\s+(property|name)=["'](og|twitter):[^"']*["'][^>]*>\s*/gi, '')
  const block = `\n    <!-- og: link preview tags -->\n    ${tags}\n    `
  const charset = /<meta\s+charset=[^>]*>/i.exec(html)
  if (charset) return html.slice(0, charset.index + charset[0].length) + block + html.slice(charset.index + charset[0].length)
  const head = /<head[^>]*>/i.exec(html)
  if (head) return html.slice(0, head.index + head[0].length) + block + html.slice(head.index + head[0].length)
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8" />${block}</head><body>${html}</body></html>`
  return html
}

/**
 * Used only when the app's index.html can't be fetched: the tags, and a link
 * to the app's home. (It can't redirect to itself: this URL is the app route.)
 */
export function fallbackShell(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0b0b0d" />
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b0d;color:#f5f0e6;font-family:system-ui,sans-serif">
    <p><a href="/" style="color:#ffc94a;font-size:20px">Open WCS Trainer</a></p>
  </body>
</html>
`
}
