import { randomUUID } from 'node:crypto';
import { test as base, expect } from '@playwright/test';
import type { Persona } from '../mock-api/personas';
import { collectPageProblems } from './page-problems';

// Must match ACCESS_TOKEN_COOKIE in apps/web/app/_auth/session.ts.
export const ACCESS_TOKEN_COOKIE = 'lms_access_token';

interface Fixtures {
  /** Signs the browser in as one of the mock API's people; returns the token it used. */
  signInAs: (persona: Persona) => Promise<string>;
}

/**
 * `test` whose `page` fails the test on any console error or failed request, and which can
 * sign in by setting the access-token cookie the web app reads.
 */
export const test = base.extend<Fixtures>({
  page: async ({ page }, use) => {
    const problems = collectPageProblems(page);
    await use(page);
    expect(problems, 'console errors and failed requests').toEqual([]);
  },
  signInAs: async ({ context, baseURL }, use, testInfo) => {
    // A new one per run, so a retry or a rerun against a mock API still running starts from zero.
    const run = randomUUID();
    await use(async (persona) => {
      // The suffix gives this run of this test its own call counter in the mock API.
      const token = `${persona}~${testInfo.testId}-${testInfo.project.name}-${run}`;
      await context.addCookies([{ name: ACCESS_TOKEN_COOKIE, value: token, url: baseURL }]);
      return token;
    });
  },
});

export { expect };
