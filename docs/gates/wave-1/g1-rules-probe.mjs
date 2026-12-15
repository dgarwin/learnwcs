import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
const env = await initializeTestEnvironment({ projectId: 'demo-g1probe', firestore: { host: 'localhost', port: 8085, rules: readFileSync('firebase/firestore.rules', 'utf8') } })
const T = '2026-12-14T18:00:00.000Z'
const look = { skin: '#e0a878', hair: '#4a2a17', hairLong: false, top: '#ffc94a', bottom: '#26324f', shoes: '#f5f0e6' }
const prof = (h) => ({ handle: h, displayName: h, role: 'both', sprite: look, catchphrase: 'hi', studio: { room: 'den' }, homeScene: 'dc', createdAt: T })
await env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore()
  for (const [u, h] of [['ann', 'ann'], ['bob', 'bob'], ['cat', 'cat']]) { await setDoc(doc(d, 'handles', h), { uid: u }); await setDoc(doc(d, 'users', u), prof(h)) }
  await setDoc(doc(d, 'friendships', 'ann_bob'), { a: 'ann', b: 'bob', via: 'qr', createdAt: T })
  await setDoc(doc(d, 'items', 'i1'), { owner: { kind: 'user', id: 'ann' }, type: 'note', title: 'x', tags: [], inStudio: true, visibility: 'friends', createdAt: T })
})
let pass = 0, fail = 0
const t = async (name, p) => { try { await p; pass++; console.log('PASS', name) } catch (e) { fail++; console.log('FAIL', name, String(e).slice(0, 120)) } }
const ann = env.authenticatedContext('ann').firestore(), bob = env.authenticatedContext('bob').firestore(), cat = env.authenticatedContext('cat').firestore(), anon = env.unauthenticatedContext().firestore()
await t('owner updates own profile', assertSucceeds(updateDoc(doc(ann, 'users', 'ann'), { catchphrase: 'new' })))
await t('other user cannot write my profile', assertFails(updateDoc(doc(bob, 'users', 'ann'), { catchphrase: 'pwn' })))
await t('owner writes library', assertSucceeds(setDoc(doc(ann, 'users/ann/library/i1'), { kind: 'item', id: 'i1', tags: [], savedAt: T })))
await t('other user cannot write my library', assertFails(setDoc(doc(bob, 'users/ann/library/i1'), { kind: 'item', id: 'i1', tags: [], savedAt: T })))
await t('owner writes drill', assertSucceeds(setDoc(doc(ann, 'users/ann/drills/i1'), { ease: 2.5, intervalDays: 1, reps: 1, due: T, lastRating: 'right' })))
await t('other user cannot write my drill', assertFails(setDoc(doc(bob, 'users/ann/drills/i1'), { ease: 2.5, intervalDays: 1, reps: 1, due: T, lastRating: 'right' })))
await t('owner logs session', assertSucceeds(setDoc(doc(ann, 'users/ann/sessions/s1'), { startedAt: T, seconds: 60, kind: 'smart', items: [], tz: 'UTC' })))
await t('other user cannot log my session', assertFails(setDoc(doc(bob, 'users/ann/sessions/s2'), { startedAt: T, seconds: 60, kind: 'smart', items: [], tz: 'UTC' })))
await t('friend reads friends item', assertSucceeds(getDoc(doc(bob, 'items/i1'))))
await t('non-friend denied friends item', assertFails(getDoc(doc(cat, 'items/i1'))))
await t('signed-out denied item', assertFails(getDoc(doc(anon, 'items/i1'))))
await t('signed-out denied profile', assertFails(getDoc(doc(anon, 'users/ann'))))
for (const p of ['friendships/ann_cat', 'handles/zzz', 'users/ann/public/stats', 'users/ann/private/reminderState', 'leaderboards/global', 'users/ann/days/2026-12-14', 'checkins/ev_2026-12-14/people/ann', 'nearby/ann'])
  await t(`client write denied: ${p}`, assertFails(setDoc(doc(ann, p), { x: 1 })))
await t('catchphrase 41 chars denied', assertFails(updateDoc(doc(ann, 'users', 'ann'), { catchphrase: 'x'.repeat(41) })))
await t('catchphrase 40 chars allowed', assertSucceeds(updateDoc(doc(ann, 'users', 'ann'), { catchphrase: 'x'.repeat(40) })))
await t('unknown field denied', assertFails(updateDoc(doc(ann, 'users', 'ann'), { isAdmin: true })))
await t('wrong type denied', assertFails(updateDoc(doc(ann, 'users', 'ann'), { role: 7 })))
await t('cannot grant self a friendship', assertFails(setDoc(doc(cat, 'friendships/ann_cat'), { a: 'ann', b: 'cat', via: 'qr', createdAt: T })))
await env.cleanup()
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
