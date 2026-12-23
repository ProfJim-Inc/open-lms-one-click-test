import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import type { Persona } from '../../../mock-api/personas';
import { AdminShellPage } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const SETTINGS = '/admin/settings';
const REFUSED = 'You do not have access to this page';

// Who types the address, and the first Settings page they may open.
const LED: readonly [Persona, string, string | RegExp][] = [
  ['it-admin', '/admin/settings/connectors', /added, all read-only$/],
  ['admin', '/admin/settings/connectors', /added, all read-only$/],
];

for (const [persona, path, heading] of LED) {
  test(`${persona}: the Settings address leads to ${path}`, async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs(persona);
    await shell.open(SETTINGS);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(shell.heading(heading)).toBeVisible();
    await expect(shell.settingsTabs).toBeVisible();
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });
}

// Who may open no Settings page, and what they are told instead.
const NOT_LED: readonly [Persona, string][] = [
  ['manager', REFUSED],
  ['author', REFUSED],
  ['unit-manager', REFUSED],
  ['learner', 'You do not have admin access'],
];

for (const [persona, heading] of NOT_LED) {
  test(`${persona}: the Settings address says "${heading}"`, async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs(persona);
    await shell.open(SETTINGS);
    await expect(page).toHaveURL(new RegExp(`${SETTINGS}$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText('This page does not exist')).toHaveCount(0);
    await expect(shell.settingsTabs).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });
}
