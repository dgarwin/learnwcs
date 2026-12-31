// WS-TIDY at 390×844 on the fake data: a note's content view, the
// one-time "Your dance card is ready" card on Home, and the e2e stacks'
// free ports. Each screen: axe finds nothing serious or critical, every tap
// target is at least 44×44, and there are no console errors. Screenshots go to
// docs/screens/tidy/. Run on its own port with PW_PORT.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED } from '@8bit/shared'
import { freePort, stackPorts } from './social/stack.ts'
import { isEmulatorStreamNoise } from './emulator-noise.ts'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'tidy')
mkdirSync(SHOTS, { recursive: true })

test.use({ serviceWorkers: 'block' })

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !isEmulatorStreamNoise(m)) errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}"`),
  )
}

async function axe(page: Page) {
  const res = await new AxeBuilder({ page }).exclude('iframe').analyze()
  return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)
}

async function start(page: Page, path: string) {
  await page.clock.setFixedTime(new Date(SEED.now))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(path)
}

async function check(page: Page, errors: string[], shot: string) {
  await page.evaluate(() => document.fonts.ready)
  expect(await axe(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({ path: join(SHOTS, shot), fullPage: true })
  expect(errors).toEqual([])
}

test('S7 Content view: someone else\'s drill has Save and Share, no back-to-studio', async ({ page }) => {
  const errors = watchErrors(page)
  await start(page, '/c/it_maya_bop')
  await expect(page.getByTestId('media-drill')).toBeVisible()
  await expect(page.getByTestId('save-to-library')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Share this drill' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to the studio' })).toHaveCount(0)
  await check(page, errors, 'content-note.png')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL('/s/u_maya')
  expect(errors).toEqual([])
})

test('e2e stacks pick free, distinct ports unless pinned', async () => {
  const a = await stackPorts()
  const b = await stackPorts()
  const all = [...Object.values(a), ...Object.values(b)]
  expect(new Set(Object.values(a)).size).toBe(6)
  // Every port picked can be listened on right now.
  for (const port of Object.values(a)) {
    await new Promise<void>((resolve, reject) => {
      const s = createServer().once('error', reject).listen(port, '127.0.0.1', () => s.close(() => resolve()))
    })
  }
  expect(all.every((p) => p > 0 && p < 65536)).toBe(true)
  expect(await stackPorts('4392')).toEqual({ web: 4392, hub: 4492, logging: 4592, firestore: 8392, auth: 9392, websocket: 9592 })
  await expect(stackPorts('nope')).rejects.toThrow(/not a port/)
  expect(await freePort()).toBeGreaterThan(0)
})
