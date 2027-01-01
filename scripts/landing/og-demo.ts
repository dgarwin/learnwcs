// The og picture service on the demo world (SEED), for recording clips:
//   node scripts/landing/og-demo.ts   (listens on 5198)
// The demo build's share links are made in the browser, so any share this
// doesn't know is drawn as Rio's "Ten-minute warm-up", the collection the clip shares.
import { serve } from '@hono/node-server'
import { SEED } from '@8bit/shared'
import { createApp } from '../../services/og/src/app.ts'
import { memoryStore } from '../../services/og/src/store.ts'

// The clip shares Rio's warm-up collection from your library.
const rio = SEED.users.u_rio
const warmup = SEED.circuits.ci_rio_warmup
const store = memoryStore()
const known = store.share.bind(store)
store.share = async (id) => (await known(id)) ?? {
  kind: 'collection', owner: 'u_rio',
  by: { name: rio.displayName, handle: rio.handle, sprite: rio.sprite },
  title: warmup.name,
  drills: warmup.steps.map((st) => ({ title: SEED.items[st.itemId]?.title ?? 'Drill', seconds: st.seconds })),
  updatedAt: SEED.now,
}
const app = createApp({ store, origin: 'https://trainwcs.com', shell: async () => undefined })
serve({ fetch: app.fetch, port: 5198 }, () => console.log('og demo on 5198'))
