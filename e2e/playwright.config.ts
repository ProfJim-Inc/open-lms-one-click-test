import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { MOCK_API_PORT } from './mock-api/personas';

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3000);
const LOCAL_WEB_URL = `http://localhost:${WEB_PORT}`;
const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;
const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const E2E_DIR = fileURLToPath(new URL('.', import.meta.url));
const deployedUrl = process.env.E2E_BASE_URL;
const reuseExistingServer = !process.env.CI;

export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: deployedUrl ?? LOCAL_WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // The learner app must work on a phone, so every spec also runs at phone size.
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  // A deployed URL is tested as is; otherwise build and serve the production web app locally,
  // next to a mock API that answers its server-side `/me` call (see mock-api/).
  // Turbo caches the build, so CI's separate build step makes this one a cache hit.
  webServer: deployedUrl
    ? undefined
    : [
        {
          command: 'node mock-api/server.ts',
          cwd: E2E_DIR,
          url: `${MOCK_API_URL}/__health`,
          reuseExistingServer,
          timeout: 30_000,
        },
        {
          command: `pnpm turbo run build --filter=@open-lms/web && pnpm --filter @open-lms/web exec next start -p ${WEB_PORT}`,
          cwd: REPO_ROOT,
          env: {
            API_BASE_URL: MOCK_API_URL,
            OIDC_ISSUER: `${MOCK_API_URL}/realms/lms`,
            LMS_WEB_URL: LOCAL_WEB_URL,
          },
          url: LOCAL_WEB_URL,
          reuseExistingServer,
          timeout: 300_000,
        },
      ],
});
