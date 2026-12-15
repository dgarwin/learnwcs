// The test stack for e2e/social.spec.ts, run with plain node (type stripping):
// the web app built with VITE_DATA=firestore served from DIST, and the real
// api (createApp) on /api with an injected clock and a recording push sender.
// Test-only routes: POST /__clock {iso} sets the api's clock; GET /__pushes
// lists the pushes "sent"; GET /__analytics lists the rows POST /api/analytics
// wrote to its in-memory sink (WS-ANALYTICS). It talks to the emulators named by
// FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { createApp } from '../../services/api/src/app.ts'
import type { PushMessage } from '../../services/api/src/social/push.ts'
import { memorySink } from '../../services/api/src/routes/analyticsSink.ts'

const port = Number(process.env.PORT)
const dist = process.env.DIST!
let now = new Date(process.env.START_AT ?? Date.now())
const pushes: { tokens: string[]; msg: PushMessage }[] = []
const analytics = memorySink() // WS-ANALYTICS

const api = createApp({
  now: () => now,
  log: () => {},
  rateLimit: { capacity: 1000, refillPerSec: 100 },
  push: { async send(tokens, msg) { pushes.push({ tokens, msg }); return { invalid: [] } } },
  analytics: { sink: analytics },
})

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff',
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const body = Buffer.concat(chunks)
  if (url.pathname === '/__clock' && req.method === 'POST') {
    now = new Date((JSON.parse(body.toString()) as { iso: string }).iso)
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ now: now.toISOString() }))
    return
  }
  if (url.pathname === '/__pushes') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(pushes))
    return
  }
  if (url.pathname === '/__analytics') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(analytics.rows))
    return
  }
  if (url.pathname.startsWith('/api/')) {
    const r = await api.fetch(new Request(url, {
      method: req.method,
      headers: Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])) as [string, string][],
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    }))
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
    return
  }
  // Static files, and the app shell for every other path.
  let file = normalize(join(dist, decodeURIComponent(url.pathname)))
  if (!file.startsWith(dist)) file = join(dist, 'index.html')
  try {
    if (!(await stat(file)).isFile()) throw new Error('dir')
  } catch {
    file = join(dist, 'index.html')
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(await readFile(file))
}).listen(port, '127.0.0.1', () => console.log(`social test stack on ${port}`))
