import { defineConfig } from 'vitest/config'

// Unit tests always run. The *.emu.test.ts suites need the Firestore emulator
// (npm run test:jobs under npm run test:emulator) and skip themselves when
// FIRESTORE_EMULATOR_HOST is unset. The 10,000-person load run needs
// REMIND_LOAD_N=10000 as well; by default it seeds 1,000.
export default defineConfig({
  test: {
    name: 'jobs',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 600_000,
  },
})
