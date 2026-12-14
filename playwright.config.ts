import { defineConfig, devices } from '@playwright/test'

// E2E for the web app: builds it, serves the build with `vite preview`, and
// drives Chromium at the design size (390×844). Run with `npm run e2e`.
// PW_PORT lets agents running previews side by side each use their own port.
const PORT = Number(process.env.PW_PORT ?? 4173)

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium', userAgent: devices['Pixel 7'].userAgent } }],
  webServer: {
    command: `npm run build && npm run preview -w apps/web -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
