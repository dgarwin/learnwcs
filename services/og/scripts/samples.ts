// Renders sample share pictures from the SEED world into docs/screens/og/:
//   node services/og/scripts/samples.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createApp } from '../src/app.ts'
import { memoryStore } from '../src/store.ts'

const out = fileURLToPath(new URL('../../../docs/screens/og/', import.meta.url))
mkdirSync(out, { recursive: true })
const app = createApp({ store: memoryStore(), shell: async () => undefined, log: () => {} })

const samples: [string, string][] = [
  ['card-link.png', '/img/card/maya.png?size=link'],
  ['card-story.png', '/img/card/maya.png?size=story'],
  ['card-coach-link.png', '/img/card/coach_rio.png?size=link'],
  ['studio-link.png', '/img/studio/u_maya.png?size=link'],
  ['studio-story.png', '/img/studio/u_maya.png?size=story'],
  ['board-link.png', '/img/board/scene:dc.png?size=link'],
  ['board-story.png', '/img/board/friends-u_me.png?size=story'],
  ['event-link.png', '/img/event/ev_bop.png?size=link'],
]
for (const [name, path] of samples) {
  const t0 = performance.now()
  const res = await app.request(path)
  if (res.status !== 200) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  writeFileSync(out + name, Buffer.from(await res.arrayBuffer()))
  console.log(`${name}  ${Math.round(performance.now() - t0)} ms`)
}
