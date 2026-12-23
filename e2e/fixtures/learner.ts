import type { Page } from '@playwright/test';
import { collectPageProblems } from './page-problems';
import { expect, test as base } from './test';

// The browser itself cancels a media request when it asks for another byte range or the player
// is taken away. That is how media loads, not a fault; an error answer would still show.
const MEDIA_CANCELLED =
  /^request failed: \S+\/(__media|learner-api\/media)\/\S+ \(net::ERR_ABORTED\)$/;

// A package saves its last work while its page is going away. The save arrives, but the page that
// asked is no longer there for the answer. The tests look at what was saved.
const SAVED_WHILE_LEAVING = /^request failed: \S+\/__packages\/[^/]+\/save \(net::ERR_ABORTED\)$/;

interface LearnerFixtures {
  /**
   * A page for a test that makes the server fail on purpose. Its console errors and failed
   * requests must each match one of the patterns the test expects, and nothing else may go wrong.
   */
  pageExpecting: (expected: readonly RegExp[]) => Promise<Page>;
}

function unexpected(problems: string[], expected: readonly RegExp[]): string[] {
  const allowed = [MEDIA_CANCELLED, SAVED_WHILE_LEAVING, ...expected];
  return problems.filter((problem) => !allowed.some((one) => one.test(problem)));
}

/** The shared `test`, with a page that plays media; every other problem still fails the test. */
export const test = base.extend<LearnerFixtures>({
  page: async ({ context }, use) => {
    const page = await context.newPage();
    const problems = collectPageProblems(page);
    await use(page);
    expect(unexpected(problems, []), 'console errors and failed requests').toEqual([]);
  },
  pageExpecting: async ({ context }, use) => {
    const checks: { problems: string[]; expected: readonly RegExp[] }[] = [];
    await use(async (expected) => {
      const page = await context.newPage();
      checks.push({ problems: collectPageProblems(page), expected });
      return page;
    });
    for (const { problems, expected } of checks) {
      expect(
        unexpected(problems, expected),
        'console errors and failed requests nobody expected',
      ).toEqual([]);
    }
  },
});

export { expect };
