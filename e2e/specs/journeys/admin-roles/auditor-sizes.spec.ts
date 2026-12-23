import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { COURSES } from '../../../mock-api/courses-data';
import { FIXTURES } from '../../../mock-api/people-data';
import { AdminShellPage } from '../../../pages/admin-shell-page';

const PAGES = [
  ['Home', '/admin'],
  ['the people list', '/admin/people'],
  ['a person', `/admin/people/${FIXTURES.twoSources}`],
  ['groups', '/admin/people/groups'],
  ['teams', '/admin/organisation'],
  ['analytics', '/admin/analytics'],
  ['the learners of a course', `/admin/analytics/${COURSES.crowded}`],
  ['the audit log', '/admin/settings/audit-log'],
] as const;
const CHANGES =
  /^(Add|Assign|Deactivate|Delete|Edit|Enroll?|Give|Invite|Make|Move|New|Publish|Remove|Rename|Save)\b/;
/** Pages an auditor is refused on: a link to one would lead nowhere. */
const CLOSED =
  /^\/admin\/(courses|roles|brand|setup|people\/new|settings\/(?!audit-log))(\/|$|\?)?/;

async function expectReadOnly(page: Page): Promise<void> {
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: CHANGES })).toHaveCount(0);
  await expect(main.getByRole('link', { name: CHANGES })).toHaveCount(0);
  await expect(main.getByRole('switch')).toHaveCount(0);
  const links = await page
    .getByRole('link')
    .evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''));
  expect(links.filter((href) => CLOSED.test(href))).toEqual([]);
}

for (const [name, path] of PAGES) {
  test(`an auditor on ${name}: nothing to change and nothing cut off, at every size`, async ({
    page,
    signInAs,
  }) => {
    test.slow();
    const shell = new AdminShellPage(page);
    await signInAs('auditor');
    await shell.openShell(path);
    const heading = shell.main.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).not.toHaveText('You do not have access to this page');
    await atEverySize(page, async () => {
      await expect(heading).toBeVisible();
      await expectReadOnly(page);
    });
  });
}
