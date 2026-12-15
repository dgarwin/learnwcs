import { newDrillState, rate, dueQueue, MIN_EASE } from '../../../packages/shared/src/sm2.ts'
import { localDay, creditDay, dayCounts, stats28, sortBoard } from '../../../packages/shared/src/scoring.ts'
import { onAppOpen, isDue, afterSend } from '../../../packages/shared/src/backoff.ts'
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m) } }
const DAY = 864e5; let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
const R = ['hard', 'right', 'easy'] as const
for (let i = 0; i < 10000; i++) {
  let t = new Date('2026-01-01T12:00:00Z'); let s = newDrillState(t)
  const n = Math.floor(rnd() * 30)
  for (let k = 0; k < n; k++) { t = new Date(new Date(s.due as any).getTime() + (rnd() * 20 - 1) * DAY); s = rate(s, R[Math.floor(rnd() * 3)], t) }
  const iv = (x: any) => new Date(x.due).getTime()
  const h = rate(s, 'hard', t), r = rate(s, 'right', t), e = rate(s, 'easy', t)
  ok(iv(e) >= iv(r) && iv(r) >= iv(h), `order ${i}`)
  for (const x of [h, r, e]) ok((x as any).ease >= MIN_EASE - 1e-9, `ease ${i}`)
  ok(iv(h) - t.getTime() <= DAY + 1000, `hard>1d ${i}`)
}
// queue: 1-minute budget gives >=1
const now = new Date('2026-06-01T00:00:00Z')
const drills = Array.from({ length: 20 }, (_, i) => ({ itemId: 'd' + i, state: { ...newDrillState(now), due: new Date(now.getTime() - (i % 7) * DAY).toISOString() }, durationSec: 300 })) as any
const q1 = dueQueue(drills, 60, now); ok(q1.length >= 1, 'budget 1 min')
const q = dueQueue(drills, 900, now); ok(q.reduce((a: number, d: any) => a + d.durationSec, 0) <= 900, 'budget trim')
for (let i = 1; i < q.length; i++) ok(q[i - 1].state.due <= q[i].state.due, 'queue order')
// day credit
ok(dayCounts(creditDay(undefined, 60)), '60s counts'); ok(!dayCounts(creditDay(undefined, 59)), '59s no')
let d = creditDay(undefined, 900); d = creditDay(d, 900); ok((d as any).seconds === 1200, 'cap 20m ' + JSON.stringify(d))
for (const [tz, iso, want] of [['America/New_York', '2026-03-10T03:59:00Z', '2026-03-09'], ['Asia/Tokyo', '2026-03-10T14:59:00Z', '2026-03-10'], ['Pacific/Auckland', '2026-03-10T10:59:00Z', '2026-03-10']] as const)
  ok(localDay(iso, tz) === want, `tz ${tz} ${localDay(iso, tz)}`)
const b = sortBoard([{ displayName: 'Zed', days28: 3, minutes28: 50 }, { displayName: 'Amy', days28: 3, minutes28: 50 }, { displayName: 'Bo', days28: 4, minutes28: 1 }, { displayName: 'Cy', days28: 3, minutes28: 60 }])
ok(b.map((x) => x.displayName).join() === 'Bo,Cy,Amy,Zed', 'board ' + b.map((x) => x.displayName))
// backoff 60 days
let st = onAppOpen(new Date('2026-01-01T09:00:00Z')); const sent: number[] = []
for (let h = 0; h < 60 * 24; h++) { const t = new Date(Date.parse('2026-01-01T09:00:00Z') + h * 36e5); if (isDue(st, t)) { sent.push(Math.round(h / 24)); st = afterSend(st, t) } }
ok(sent.join() === '1,3,7,15,31', 'backoff ' + sent)
console.log(fail ? `FAILURES ${fail}` : 'ALL PASS')
