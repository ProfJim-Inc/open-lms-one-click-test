import { defineConfig } from 'vitest/config';

// The first lint in each file loads the TypeScript resolver from cold, which takes seconds under load.
export default defineConfig({
  test: { testTimeout: 30_000 },
});
