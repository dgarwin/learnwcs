// The og service (TECH_DESIGN.md section 4): share cards and Open Graph pages.
// Wave 0 is a hello world with a health check. WS-OG fills in /og/u/:handle
// and /img/{card|studio|board}/:id.png.
import { Hono } from 'hono'

export function createApp(version = process.env.K_REVISION ?? 'dev') {
  const app = new Hono()
  app.get('/healthz', (c) => c.json({ ok: true as const, service: 'og', version }))

  // Firebase Hosting rewrites /og/** and /img/** to this service without
  // stripping the prefix, so the health check also answers under /og.
  const root = new Hono()
  root.route('/og', app)
  root.route('/', app)
  root.notFound((c) => c.json({ error: { code: 'not_found', message: 'no such route' } }, 404))
  root.onError((err, c) => {
    console.error(JSON.stringify({ severity: 'ERROR', message: err.message, stack: err.stack }))
    return c.json({ error: { code: 'internal', message: 'something went wrong' } }, 500)
  })
  return root
}
