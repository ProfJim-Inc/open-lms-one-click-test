import { type Page } from '@playwright/test';

const FIRST_ERROR_STATUS = 400;

const aborted = (url: string): string => `request failed: ${url} (net::ERR_ABORTED)`;

/** Records every console error, uncaught exception and failed request the page produces. */
export function collectPageProblems(page: Page): string[] {
  const problems: string[] = [];
  const downloads = new Set<string>();
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(`console error: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
  // The browser gives up the page load that turns into a download, before or after it says so.
  page.on('download', (file) => {
    downloads.add(file.url());
    const at = problems.indexOf(aborted(file.url()));
    if (at >= 0) {
      problems.splice(at, 1);
    }
  });
  page.on('requestfailed', (request) => {
    const problem = `request failed: ${request.url()} (${request.failure()?.errorText})`;
    if (!(downloads.has(request.url()) && problem === aborted(request.url()))) {
      problems.push(problem);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= FIRST_ERROR_STATUS) {
      problems.push(`HTTP ${response.status()}: ${response.url()}`);
    }
  });
  return problems;
}
