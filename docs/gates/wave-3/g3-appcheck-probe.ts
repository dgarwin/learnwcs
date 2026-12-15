import { createApp } from '../../../services/api/src/app.ts'
const verifier = { verifyToken: async (t: string) => { if (t !== 'good') throw new Error('bad'); return { appId: 'x' } } }
const app = createApp({ requireAppCheck: true, appCheck: verifier as any } as any)
for (const tok of [undefined, 'nope', 'good']) for (const [m, p] of [['GET', '/u/maya'], ['POST', '/me/starter'], ['POST', '/analytics']]) {
  const r = await app.request(p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { 'x-firebase-appcheck': tok } : {}) }, body: m === 'POST' ? '{}' : undefined })
  console.log(String(tok).padEnd(9), m, p.padEnd(12), r.status, (await r.text()).slice(0, 90))
}
