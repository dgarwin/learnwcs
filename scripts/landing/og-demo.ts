// The og picture service on the demo world (SEED), for recording clips:
//   node scripts/landing/og-demo.ts   (listens on 5198)
// The demo build's share links are made in the browser, so any share this
// doesn't know is drawn as your drill "Keep my frame", the one the clip shares.
import { serve } from '@hono/node-server'
import { SEED } from '@8bit/shared'
import { createApp } from '../../services/og/src/app.ts'
import { memoryStore } from '../../services/og/src/store.ts'

const me = SEED.users.u_me
const frame = SEED.items.it_me_frame
const store = memoryStore()
const known = store.share.bind(store)
store.share = async (id) => (await known(id)) ?? {
  kind: 'drill', owner: 'u_me',
  by: { name: me.displayName, handle: me.handle, sprite: me.sprite },
  title: frame.title,
  drills: [{ title: frame.title, text: frame.text, seconds: frame.durationSec ?? 60 }],
  updatedAt: SEED.now,
}
const app = createApp({ store, origin: 'https://trainwcs.com', shell: async () => undefined })
serve({ fetch: app.fetch, port: 5198 }, () => console.log('og demo on 5198'))
