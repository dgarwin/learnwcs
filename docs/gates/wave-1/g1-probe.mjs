// Independent Gate 1 API probes against a running API on :8401 and the auth emulator on :9099.
const API = 'http://localhost:8401', AUTH = 'http://localhost:9099'
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`) }
const isErr = (b) => b && b.error && typeof b.error.code === 'string' && typeof b.error.message === 'string' && Object.keys(b).length === 1
async function user(email) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }) })
  const j = await r.json(); return { token: j.idToken, uid: j.localId }
}
const call = async (method, path, token, body) => {
  const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  let j = null; try { j = await r.json() } catch {}
  return { s: r.status, j }
}
const sfx = Date.now().toString(36).slice(-5)
const A = await user(`a${sfx}@x.test`), B = await user(`b${sfx}@x.test`)
const hA = `gate_a_${sfx}`, hB = `gate_b_${sfx}`
check('A claims handle', (await call('POST', '/api/handles/claim', A.token, { handle: hA })).s === 200)
check('B claims handle', (await call('POST', '/api/handles/claim', B.token, { handle: hB })).s === 200)
// profile docs so /u and /friends have something (owner write via API isn't a thing; use the emulator REST as admin)
const look = { skin: '#e0a878', hair: '#4a2a17', hairLong: false, top: '#ffc94a', bottom: '#26324f', shoes: '#f5f0e6' }
for (const [u, h] of [[A, hA], [B, hB]]) {
  const doc = { handle: h, displayName: h, role: 'both', sprite: look, catchphrase: 'hi', studio: { room: 'den' }, homeScene: 'dc', createdAt: new Date().toISOString() }
  const toV = (v) => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toV(x)])) } }
  const r = await fetch(`http://localhost:8085/v1/projects/demo-8bitwcs/databases/(default)/documents/users/${u.uid}`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ fields: toV(doc).mapValue.fields }) })
  if (!r.ok) console.log('profile write', r.status, await r.text())
  const s = await fetch(`http://localhost:8085/v1/projects/demo-8bitwcs/databases/(default)/documents/users/${u.uid}/private/settings`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { email: { stringValue: `secret-${sfx}@x.test` } } }) })
  if (!s.ok) console.log('settings write', s.status)
}
// /friends
let r = await call('POST', '/api/friends', B.token, { handle: hA, via: 'qr' })
check('friends created', r.s === 200 && r.j.created === true, JSON.stringify(r.j).slice(0, 80))
const fid = [A.uid, B.uid].sort().join('_')
check('friendship id is sorted pair', r.j?.friendshipId === fid)
r = await call('POST', '/api/friends', B.token, { handle: hA, via: 'qr' })
check('friends idempotent', r.s === 200 && r.j.created === false)
r = await call('POST', '/api/friends', A.token, { handle: hB, via: 'link' })
check('other side sees same friendship', r.s === 200 && r.j.created === false && r.j.friendshipId === fid)
const list = await (await fetch(`http://localhost:8085/v1/projects/demo-8bitwcs/databases/(default)/documents/friendships`, { headers: { authorization: 'Bearer owner' } })).json()
check('exactly one friendship doc for the pair', (list.documents ?? []).filter((d) => d.name.endsWith('/' + fid)).length === 1)
r = await call('POST', '/api/friends', A.token, { handle: hA, via: 'qr' }); check('self → 400', r.s === 400 && isErr(r.j), r.s)
r = await call('POST', '/api/friends', A.token, { handle: `nobody_${sfx}`, via: 'qr' }); check('unknown → 404', r.s === 404 && isErr(r.j), r.s)
r = await call('POST', '/api/friends', null, { handle: hB, via: 'qr' }); check('no token → 401', r.s === 401 && isErr(r.j), r.s)
r = await call('POST', '/api/friends', 'garbage.token.x', { handle: hB, via: 'qr' }); check('bad token → 401', r.s === 401 && isErr(r.j), r.s)
r = await call('POST', '/api/friends', A.token, { nope: 1 }); check('bad body → 400', r.s === 400 && isErr(r.j), r.s)
// 20 concurrent claims
const users = await Promise.all(Array.from({ length: 20 }, (_, i) => user(`c${i}${sfx}@x.test`)))
const race = `race_${sfx}`
const res = await Promise.all(users.map((u) => call('POST', '/api/handles/claim', u.token, { handle: race })))
const wins = res.filter((x) => x.s === 200).length, conflicts = res.filter((x) => x.s === 409 && isErr(x.j)).length
check('20 concurrent claims → exactly 1 success', wins === 1 && conflicts === 19, `wins=${wins} 409s=${conflicts}`)
// /u/:handle public only
r = await call('GET', `/api/u/${hA}`)
const txt = JSON.stringify(r.j)
check('/u/:handle 200 public', r.s === 200 && r.j.handle === hA, txt.slice(0, 60))
check('/u/:handle leaks no email/settings', !/secret-|@x\.test|email|pushTokens|reminders|settings/.test(txt))
r = await call('GET', `/api/u/nobody_${sfx}`); check('/u unknown → 404', r.s === 404 && isErr(r.j))
// unfurl SSRF through the real API
for (const u of ['http://169.254.169.254/latest/meta-data', 'http://localhost/', 'http://127.0.0.1:80/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'file:///etc/passwd', 'http://[::1]/', 'http://2130706433/', 'http://0x7f000001/', 'http://metadata.google.internal/']) {
  r = await call('POST', '/api/unfurl', A.token, { url: u })
  check(`unfurl rejects ${u}`, r.s === 400 && isErr(r.j), r.s)
}
r = await call('POST', '/api/unfurl', null, { url: 'https://example.com' }); check('unfurl no token → 401', r.s === 401)
// remaining Wave 2 stubs
for (const [m, p] of [['POST', '/api/checkins'], ['POST', '/api/nearby'], ['GET', '/api/nearby'], ['POST', '/api/pokes']]) {
  r = await call(m, p, A.token, m === 'POST' ? {} : undefined); check(`${m} ${p} stub`, [400, 501].includes(r.s) && isErr(r.j), r.s)
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
