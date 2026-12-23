import { defineConfig, devices } from '@playwright/test';

/** The journey through a real Compose install. It starts nothing: see real-install.yml. */
export default defineConfig({
  testDir: '.',
  outputDir: './out/results',
  forbidOnly: !!process.env.CI,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
