import { defineConfig } from 'vitest/config'

// Unit tests always run. The *.emu.test.ts suites need the Auth and Firestore
// emulators (npm run test:api, or npm run test:emulator from the repo root)
// and skip themselves when FIRESTORE_EMULATOR_HOST is unset.
export default defineConfig({
  test: {
    name: 'api',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // server.ts only starts the listener; unfurl belongs to WS-INT.
      exclude: ['src/server.ts', 'src/unfurl/**'],
      reporter: ['text-summary', 'text'],
      reportsDirectory: '../../node_modules/.cache/api-coverage',
      thresholds: { lines: 80 },
    },
  },
})
