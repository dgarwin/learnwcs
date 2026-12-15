import { defineConfig } from 'vitest/config'

// WS-LAUNCH: the event poster PDFs, decoded back to their QR codes.
export default defineConfig({
  test: { name: 'posters', include: ['*.test.ts'], testTimeout: 30_000 },
})
