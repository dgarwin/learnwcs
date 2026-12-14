// Gate 1, Integrations: each provider's embed loads in the content view
// without console errors. External networks may be blocked in CI, so the
// YouTube, Spotify and Apple Music embed hosts are intercepted with
// page.route and answered with a stub page: the test checks our side (the
// iframe, its src host, sandbox and allow attributes, and that it loads)
// deterministically, not the providers' own players.
import { expect, test, type Page } from '@playwright/test'

const EMBED_HOSTS = /^https:\/\/(www\.youtube-nocookie\.com|open\.spotify\.com|embed\.music\.apple\.com)\//

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function stubEmbeds(page: Page) {
  const hits: string[] = []
  await page.route(EMBED_HOSTS, (route) => {
    hits.push(route.request().url())
    return route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><title>stub</title></head><body><p data-stub>stub player: ${new URL(route.request().url()).host}</p></body></html>`,
    })
  })
  // Nothing else may leave the machine either.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => (EMBED_HOSTS.test(route.request().url()) ? route.fallback() : route.abort()))
  return hits
}

const PLAYERS = [
  { section: 'youtube', host: 'www.youtube-nocookie.com', src: 'https://www.youtube-nocookie.com/embed/aB3dE5fG7hJ' },
  { section: 'youtube-short', host: 'www.youtube-nocookie.com', src: 'https://www.youtube-nocookie.com/embed/Zx9_Yw8-Vu7' },
  { section: 'spotify-track', host: 'open.spotify.com', src: 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC' },
  { section: 'spotify-playlist', host: 'open.spotify.com', src: 'https://open.spotify.com/embed/playlist/5pRaCt1ceWcsPlAyL1st90' },
  { section: 'apple', host: 'embed.music.apple.com', src: 'https://embed.music.apple.com/us/song/blues-walk/1440818839' },
] as const

test('/dev/media renders every player and each embed loads with zero console errors', async ({ page }) => {
  const errors = watchErrors(page)
  const hits = await stubEmbeds(page)
  const res = await page.goto('/dev/media')
  expect(res?.status()).toBe(200)
  await expect(page.getByTestId('screen-dev-media')).toBeVisible()

  for (const p of PLAYERS) {
    const frame = page.getByTestId(`dev-media-${p.section}`).locator('iframe')
    await expect(frame).toHaveCount(1)
    const src = (await frame.getAttribute('src'))!
    expect(new URL(src).host, p.section).toBe(p.host)
    expect(src).toBe(p.src)
    await expect(frame).toHaveAttribute('loading', 'lazy')
    await expect(frame).toHaveAttribute('title', /.+/)
    await expect(frame).toHaveAttribute('allow', /encrypted-media/)
    expect((await frame.getAttribute('sandbox'))!.split(' ')).toEqual(expect.arrayContaining(['allow-scripts', 'allow-same-origin']))
    // Lazy iframes load once near the viewport.
    await frame.scrollIntoViewIfNeeded()
    await expect(page.frameLocator(`[data-testid="dev-media-${p.section}"] iframe`).locator('[data-stub]')).toContainText(p.host)
  }
  expect(new Set(hits.map((u) => new URL(u).host))).toEqual(new Set(PLAYERS.map((p) => p.host)))

  // Instagram: a link out, never an iframe.
  const ig = page.getByTestId('dev-media-instagram')
  await expect(ig.locator('iframe')).toHaveCount(0)
  const out = ig.getByRole('link', { name: /Open in Instagram/ })
  await expect(out).toHaveAttribute('href', 'https://www.instagram.com/p/C0d3Ab12xyz/')
  await expect(out).toHaveAttribute('target', '_blank')
  await expect(out).toHaveAttribute('rel', /noopener/)

  // Note and drill show their text; the drill its duration.
  await expect(page.getByTestId('dev-media-note')).toContainText('Settle into the anchor')
  await expect(page.getByTestId('dev-media-drill')).toContainText('Triples on the spot')
  await expect(page.getByTestId('dev-media-drill')).toContainText('1:30')

  expect(errors, 'console and page errors').toEqual([])
})

test('the practice track plays and stops at a chosen tempo (80–120 BPM)', async ({ page }) => {
  const errors = watchErrors(page)
  await stubEmbeds(page)
  await page.goto('/dev/media')
  const track = page.getByTestId('practice-track')
  await track.scrollIntoViewIfNeeded()
  const slider = track.getByRole('slider')
  await expect(slider).toHaveAttribute('min', '80')
  await expect(slider).toHaveAttribute('max', '120')
  await expect(track).toContainText('92 BPM')
  await slider.fill('110')
  await expect(track).toContainText('110 BPM')

  await track.getByRole('button', { name: 'Play' }).click()
  await expect(track.getByRole('button', { name: 'Stop' })).toBeVisible()
  // The groove engine is running: its beat listener moves the marker.
  await expect.poll(async () => Number(await track.locator('.practice-beat').getAttribute('data-beat')), { timeout: 5000 }).toBeGreaterThan(0)
  await slider.fill('80')
  await expect(track).toContainText('80 BPM')
  await track.getByRole('button', { name: 'Stop' }).click()
  await expect(track.getByRole('button', { name: 'Play' })).toBeVisible()
  expect(errors).toEqual([])
})
