import { expect, type Page } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';
import { expectNoHorizontalOverflow } from './layout';

// The mock API puts this in every error message; a page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

/** What every screen owes in every state: accessible, no sideways scroll, no raw API text. */
export async function expectSound(page: Page): Promise<void> {
  // Next.js takes the title away for a moment while it shows a new address.
  await expect(page).toHaveTitle(/\S/);
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
}
