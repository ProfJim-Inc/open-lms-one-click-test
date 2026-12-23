import { expect, type Page, type Request } from '@playwright/test';

const SIGN_IN = /\/auth\/sign-in(\?|$)/;

/**
 * Stands in for the sign-in provider, which the mock set-up has none of: the journey ends where
 * the browser asks to sign in, and that request says where it will land afterwards. An email may
 * only be in its body.
 */
export async function signInAsked(
  page: Page,
  go: () => Promise<void>,
): Promise<{ searchParams: URLSearchParams }> {
  await page.route(SIGN_IN, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Sign in</title><h1>Sign in</h1>' }),
  );
  const [asked] = await Promise.all([
    page.waitForRequest((request: Request) => SIGN_IN.test(request.url())),
    go(),
  ]);
  const { searchParams } = new URL(asked.url());
  expect(searchParams.has('email')).toBe(false);
  new URLSearchParams(asked.postData() ?? '').forEach((value, name) =>
    searchParams.append(name, value),
  );
  return { searchParams };
}
