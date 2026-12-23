import { defineConfig } from 'vitest/config';

// Tests on the real tables start an in-process Postgres, from a copy the global setup makes once.
export default defineConfig({
  test: {
    globalSetup: './src/__tests__/global-setup.ts',
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
