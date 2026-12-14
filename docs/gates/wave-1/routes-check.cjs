const { chromium } = require('playwright')
const routes = ['/u/maya','/start','/','/map','/map/search','/s/u_maya','/e/ev_bop','/find','/scan','/train','/train/play','/library','/library/add','/circuits/new','/ranks','/ranks/me','/share/card','/settings/reminders']
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  let fails = 0
  for (const r of routes) {
    const p = await ctx.newPage(); const errs = []
    p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(String(e)))
    const res = await p.goto('http://localhost:4317' + r, { waitUntil: 'networkidle' })
    const tid = await p.locator('[data-testid^="screen-"]').first().getAttribute('data-testid').catch(() => null)
    const h1 = (await p.locator('h1').first().textContent().catch(() => '')).trim()
    await p.screenshot({ path: process.argv[2] + '/' + (r.replace(/\//g, '_') || '_') + '.png' })
    const ok = res.status() === 200 && tid && errs.length === 0
    if (!ok) fails++
    console.log(`${ok ? 'PASS' : 'FAIL'} ${r} status=${res.status()} ${tid} h1="${h1}" errors=${errs.length} ${errs.join(' | ')}`)
    await p.close()
  }
  // tab bar + back
  const p = await ctx.newPage(); await p.goto('http://localhost:4317/')
  const seq = []
  for (const t of ['Map', 'Train', 'Ranks', 'Home']) { await p.getByRole('link', { name: t, exact: true }).click(); await p.waitForTimeout(150); seq.push(new URL(p.url()).pathname) }
  await p.goBack(); await p.waitForTimeout(150); seq.push('back→' + new URL(p.url()).pathname)
  console.log('tabs', seq.join(' '))
  await b.close(); process.exit(fails ? 1 : 0)
})()
