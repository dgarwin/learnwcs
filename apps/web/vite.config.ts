import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { VitePWA } from 'vite-plugin-pwa'
import type { PluginOption } from 'vite'
import { defineConfig } from 'vitest/config'

// The build id shown in <html data-build> and <meta name="build-id">: VITE_BUILD_ID
// if set (CI, the update e2e test), else the git commit, else "dev".
function buildId() {
  if (process.env.VITE_BUILD_ID) return process.env.VITE_BUILD_ID
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'
  } catch {
    return 'dev'
  }
}
process.env.VITE_BUILD_ID = buildId()

// ---- WS-LAUNCH ----
// Built stylesheets load without blocking the first paint: index.html paints its
// inline boot frame at once, and main.tsx waits for the sheets before React
// renders (so there is no flash of unstyled app). Lighthouse perf on slow 4G.
function asyncCss(): PluginOption {
  return {
    name: 'launch-async-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
          `<link rel="preload" as="style" crossorigin href="$1" data-async-css onload="this.onload=null;this.rel='stylesheet'">` +
            `<noscript><link rel="stylesheet" crossorigin href="$1"></noscript>`,
        ),
    },
  }
}
// ---- end WS-LAUNCH ----

// A normal multi-file build into apps/web/dist. index.html is the entry.
export default defineConfig({
  plugins: [
    react(),
    asyncCss(),
    // PWA: manifest, icons, and the service worker in src/pwa/sw.ts (precache,
    // offline, runtime caches, FCM push). registerType 'prompt': a new version
    // waits until the user taps "Update available" (src/pwa/UpdateToast.tsx).
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-64.png'],
      manifest: {
        id: '/',
        name: '8 Bit WCS',
        short_name: '8 Bit WCS',
        description: 'A cozy pixel world for the West Coast Swing scene: make a dancer, swap codes, train a minute a day.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0b0b0d',
        background_color: '#0b0b0d',
        categories: ['education', 'entertainment', 'social'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // The app shell: code, styles and the pages (plus, added by the plugin,
        // the manifest, its icons and includeAssets). Fonts and other images are
        // cached at runtime instead (see sw.ts).
        globPatterns: ['**/*.{js,css,html}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks, so an app update doesn't re-download React and friends.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/ },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]/ },
            { name: 'zod', test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  preview: { port: 4173, strictPort: true },
  test: {
    name: 'web',
    environment: 'happy-dom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
  },
})
