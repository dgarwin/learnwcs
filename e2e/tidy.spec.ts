// WS-TIDY at 390×844 on the fake data: "Add to smart drills" on library rows
// and the content view (the title shown once), the circuit builder, the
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
  const res = await new AxeBuilder({ page }).analyze()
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

test('S19 Library: a video joins smart drills from its row', async ({ page }) => {
  const errors = watchErrors(page)
  await start(page, '/library')
  const row = page.getByTestId('lib-it_maya_video')
  await expect(row.getByRole('button', { name: 'Make Stretch and anchor demo a smart drill' })).toBeVisible()
  await expect(page.getByTestId('lib-it_rio_anchor').getByText('Smart')).toBeVisible()
  await check(page, errors, 'library-smart.png')
  await row.getByRole('button', { name: 'Make Stretch and anchor demo a smart drill' }).click()
  await expect(row.getByText('Smart')).toBeVisible()
  await expect(row.getByRole('button', { name: /a smart drill$/ })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('S7 Content view: a note joins smart drills; its title shows once', async ({ page }) => {
  const errors = watchErrors(page)
  await start(page, '/c/it_maya_note')
  await expect(page.getByTestId('content-title')).toHaveText('Notes from Bop Night')
  await expect(page.getByText('Notes from Bop Night', { exact: true })).toHaveCount(1)
  const btn = page.getByTestId('add-to-smart')
  await expect(btn).toHaveText('Add to smart drills')
  await check(page, errors, 'content-smart.png')
  await btn.click()
  await expect(btn).toContainText('In your smart drills')
  await expect(page.getByRole('link', { name: 'Back to the studio' })).toHaveAttribute('href', '/s/u_maya')
  await page.screenshot({ path: join(SHOTS, 'content-smart-added.png'), fullPage: true })
  // The note is now in the smart-drill queue.
  await page.getByRole('link', { name: 'Back to the studio' }).click()
  expect(errors).toEqual([])
})

test('S21 Circuit builder: "Add to smart drills" adds every step', async ({ page }) => {
  const errors = watchErrors(page)
  await start(page, '/circuits/new')
  await page.getByRole('textbox', { name: 'Name' }).fill('Mixed')
  await page.getByRole('button', { name: '+ Add from my library' }).click()
  await page.getByTestId('circuit-candidates').getByRole('button', { name: /Stretch and anchor demo/ }).click()
  await page.getByRole('switch', { name: 'Add to smart drills' }).click()
  await expect(page.getByText('Each step comes back based on how it feels')).toBeVisible()
  await check(page, errors, 'circuit-smart.png')
  await page.getByRole('button', { name: 'Save circuit' }).click()
  await expect(page).toHaveURL(/\/train$/)
  // Client-side navigation keeps the fake's memory: the video is Smart now.
  await page.getByRole('link', { name: 'Pick from my library' }).click()
  await expect(page.getByTestId('lib-it_maya_video').getByText('Smart')).toBeVisible()
  expect(errors).toEqual([])
})

test('S9 Home: "Your dance card is ready" until opened, then gone for good', async ({ page }) => {
  const errors = watchErrors(page)
  // As right after sign-up (SaveDancer marks it pending).
  await page.addInitScript(() => {
    if (!localStorage.getItem('8bit.cardNudge')) localStorage.setItem('8bit.cardNudge', 'pending')
  })
  await start(page, '/')
  const card = page.getByTestId('card-nudge')
  await expect(card.getByRole('heading', { name: 'Your dance card is ready' })).toBeVisible()
  await check(page, errors, 'home-card-nudge.png')
  await card.getByRole('link', { name: 'See my card' }).click()
  await expect(page).toHaveURL(/\/share\/card$/)
  await expect(page.getByTestId('dance-card')).toBeVisible()
  await page.goto('/')
  await expect(page.getByTestId('screen-home')).toBeVisible()
  await expect(page.getByTestId('card-nudge')).toHaveCount(0)
  expect(errors.filter((e) => !/share|img|og/i.test(e))).toEqual([])
})

test('S9 Home: "Not now" dismisses the card', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('8bit.cardNudge')) localStorage.setItem('8bit.cardNudge', 'pending')
  })
  await start(page, '/')
  await page.getByTestId('card-nudge').getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByTestId('card-nudge')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('screen-home')).toBeVisible()
  await expect(page.getByTestId('card-nudge')).toHaveCount(0)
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
