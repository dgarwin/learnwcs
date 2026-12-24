// WS-STUDIO (S6 studio, S7 content view, S20 add content) over the fake
// client at 390×844: open a friend's studio and save what's in it, add a
// YouTube link with tags, and edit your own studio. Each screen is checked
// with axe (no serious or critical violations), for 44×44 tap targets and for
// zero console errors, and screenshotted to docs/screens/studio/.
//
// Other agents may run previews too: set PW_PORT to a free port.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screens', 'studio')
mkdirSync(SHOTS, { recursive: true })

// 1×1 gold pixel, for thumbnails.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+hc2rNAAAAABJRU5ErkJggg==', 'base64')

/** Nothing leaves the machine: embeds get a stub page, images a pixel. */
async function offline(page: Page) {
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    const req = route.request()
    if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
    return route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html lang="en"><head><title>stub player</title></head><body><p>stub player</p></body></html>',
    })
  })
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5)
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`),
  )
}

/** axe (serious and critical only), tap targets, and a screenshot. */
async function checkScreen(page: Page, shot?: string) {
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const axe = await new AxeBuilder({ page }).exclude('iframe').analyze()
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  expect(await smallTargets(page), 'tap targets under 44×44').toEqual([])
  if (shot) await page.screenshot({ path: join(SHOTS, shot), fullPage: true })
}

/** Client-side navigation, so the in-memory fake keeps its state (a reload would reset it). */
async function spaGo(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

// The service worker would fetch images itself, past page.route.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await offline(page)
})

test('a friend’s studio: tap the TV, see the video, save it to the library', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_maya')
  await expect(page.getByRole('heading', { level: 1, name: 'Maya’s studio' })).toBeVisible()
  await expect(page.getByTestId('studio-bubble')).toContainText('Stretch it out!')
  await expect(page.getByTestId('studio-items').getByRole('link')).toHaveCount(3)
  await checkScreen(page, 'S6-studio-maya.png')

  await page.getByRole('button', { name: 'Video: Stretch and anchor demo' }).click()
  await expect(page).toHaveURL('/c/it_maya_video')
  await expect(page.getByRole('heading', { level: 1, name: 'Maya’s TV' })).toBeVisible()
  await expect(page.getByTestId('content-title')).toHaveText('Stretch and anchor demo')
  await expect(page.getByTestId('media-youtube').locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/)
  await expect(page.getByText('#stretch')).toBeVisible()

  // Seeded as saved: take it out, then save it again.
  const save = page.getByTestId('save-to-library')
  await expect(save).toHaveAttribute('aria-pressed', 'true')
  await save.click()
  await expect(save).toHaveAttribute('aria-pressed', 'false')
  await expect(save).toContainText('Save to my library')
  await checkScreen(page, 'S7-content-view.png')
  await save.click()
  await expect(save).toHaveAttribute('aria-pressed', 'true')
  await expect(save).toContainText('Saved to your library')
  await checkScreen(page, 'S7-content-view-saved.png')

  // The library is drills and circuits only, so a saved video isn't listed there.
  await spaGo(page, '/library')
  await expect(page.getByTestId('library-list')).not.toContainText('Stretch and anchor demo')

  expect(errors).toEqual([])
})

test('a friend’s note in the studio, and an event’s studio', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_maya')
  await page.getByRole('button', { name: 'Note: Notes from Bop Night' }).click()
  await expect(page.getByTestId('media-note')).toContainText('Keep the anchor small')
  await page.getByRole('button', { name: 'Report' }).click()
  await checkScreen(page, 'S7-content-note-report.png')
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByText(/Thanks for telling us/)).toBeVisible()

  await page.goto('/e/ev_bop')
  await expect(page.getByRole('group', { name: 'Bop Night’s studio' })).toBeVisible()
  await page.getByRole('button', { name: /^Note: Bop Night/ }).click()
  await expect(page).toHaveURL('/c/it_bop_poster')
  await expect(page.getByRole('heading', { level: 1, name: 'Bop Night’s notebook' })).toBeVisible()
  expect(errors).toEqual([])
})

test('add a YouTube link with tags; it appears in my studio', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/library/add')
  await expect(page.getByRole('heading', { level: 1, name: 'Add to your studio' })).toBeVisible()
  await checkScreen(page, 'S20-add-content-empty.png')

  // The fake client stands in for POST /unfurl.
  await page.getByLabel('Link').fill('youtube.com/watch?v=aqz-KE-bpKQ')
  await page.getByLabel('Link').blur()
  await expect(page.getByTestId('unfurl-preview')).toContainText('A YouTube video')
  await expect(page.getByLabel('Title')).toHaveValue('A YouTube video')
  await page.getByLabel('Title').fill('Anchor study')
  await page.getByLabel(/^Say something/).fill('Watch the anchor at 1:20.')
  await page.getByRole('textbox', { name: /^Tags/ }).fill('anchor')
  await page.keyboard.press('Enter')
  await page.getByRole('textbox', { name: /^Tags/ }).fill('#Musicality')
  await page.getByRole('button', { name: 'Add tag' }).click()
  await expect(page.getByTestId('tag-chips').getByRole('button')).toHaveText(['#anchor ×', '#musicality ×'])
  await checkScreen(page, 'S20-add-content.png')
  await page.getByRole('button', { name: 'Add it' }).click()

  await expect(page).toHaveURL(/\/c\/it_/)
  await expect(page.getByRole('heading', { level: 1, name: 'Your TV' })).toBeVisible()
  await expect(page.getByTestId('content-title')).toHaveText('Anchor study')
  await expect(page.getByText('You said')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible()
  // Your own things are already yours: no Save to my library.
  await expect(page.getByTestId('save-to-library')).toHaveCount(0)
  await checkScreen(page, 'S7-content-mine.png')

  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL('/s/u_me')
  await expect(page.getByRole('button', { name: 'Video: Anchor study' })).toBeVisible()
  await expect(page.getByTestId('studio-items')).toContainText('Anchor study')
  expect(errors).toEqual([])
})

test('edit my studio room and catchphrase; it stays after navigating away', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/s/u_me')
  await expect(page.getByRole('heading', { level: 1, name: 'Your studio' })).toBeVisible()
  await expect(page.getByTestId('studio-room')).toHaveAttribute('data-room', 'den')
  await page.getByRole('button', { name: 'Edit my studio' }).click()
  await page.getByRole('button', { name: 'Garage' }).click()
  await page.getByLabel('Catchphrase').fill('One more triple?')
  await page.getByRole('button', { name: 'Outfit colour 3' }).click()
  await checkScreen(page, 'S6-studio-edit.png')
  await page.getByRole('button', { name: 'Save my studio' }).click()
  await expect(page.getByTestId('studio-room')).toHaveAttribute('data-room', 'garage')
  await expect(page.getByTestId('studio-bubble')).toContainText('One more triple?')

  // Away (tab bar) and back (Map → your home → Go inside).
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Train' }).click()
  await expect(page.getByTestId('screen-train')).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' }).click()
  await page.getByTestId('map-nodes').getByRole('button', { name: /^You, your home/ }).focus()
  await page.keyboard.press('Enter')
  await page.getByTestId('map-card').getByRole('button', { name: 'Go inside' }).click()
  await expect(page).toHaveURL('/s/u_me')
  await expect(page.getByTestId('studio-room')).toHaveAttribute('data-room', 'garage')
  await expect(page.getByTestId('studio-bubble')).toContainText('One more triple?')
  await checkScreen(page, 'S6-studio-mine.png')
  expect(errors).toEqual([])
})
