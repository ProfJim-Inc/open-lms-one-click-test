import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { controlOrgTree } from '../../../helpers/org-tree-api';
import { UNITS } from '../../../mock-api/org-tree-data';
import { AdminShellPage } from '../../../pages/admin-shell-page';
import { OrgTreePage } from '../../../pages/org-tree-page';

const CHANGES = ['Add division', 'Add under it', 'Rename', 'Move', 'Delete'];

test.skip(noMockApi, 'signing in needs the mock API');

test('a manager over one unit sees that part of the tree and cannot change it', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  const shell = new AdminShellPage(page);
  await signInAs('unit-manager');
  await org.open();
  await expect(org.rows).toHaveCount(1);
  await expect(org.row('Engineering')).toHaveAttribute('aria-level', '1');
  if (!isMobile) {
    expect(await shell.menuLabels()).toEqual(['Home', 'People', 'Teams', 'Analytics']);
  }

  await org.search.fill('enterprise');
  await expect(org.main.getByText('Nothing found')).toBeVisible();
  await org.search.fill('');

  await org.row('Engineering').click();
  await expect(org.people).toHaveCount(3);
  await expect(org.card('Managers')).toHaveCount(0);
  for (const name of CHANGES) {
    await expect(org.button(name)).toHaveCount(0);
  }
  await expect(org.addPeople).toHaveCount(0);
  await expect(org.removeFromUnit()).toHaveCount(0);
  await expectNoA11yViolations(page);

  await test.step('a person of their unit opens from its card, read only', async () => {
    await expect(org.people.getByRole('link')).toHaveCount(3);
    await org.people.getByRole('link', { name: 'Amara Brandt' }).click();
    await expect(page).toHaveURL(/\/admin\/people\/b{8}-/);
    await expect(page.getByRole('heading', { level: 1, name: 'Amara Brandt' })).toBeVisible();
    await expect(org.button('Deactivate')).toHaveCount(0);
  });

  await org.open(UNITS.sales);
  await expect(org.main.getByText('This unit was not found')).toBeVisible();
});

test('a manager across the organisation reads the whole tree and changes nothing', async ({
  page,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('manager');
  await org.open(UNITS.engineering);
  await expect(org.people).toHaveCount(3);
  for (const name of CHANGES) {
    await expect(org.button(name)).toHaveCount(0);
  }
  await expect(org.addPeople).toHaveCount(0);
  await expect(org.removeFromUnit()).toHaveCount(0);
  await expect(org.toRoles).toHaveCount(0);
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
});

test('an organisation with no units says how to start', async ({ page, request, signInAs }) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await controlOrgTree(request, token, { op: 'clear' });
  await org.open();
  await expect(org.main.getByText('No divisions or teams yet')).toBeVisible();
  await expect(org.search).toHaveCount(0);
  await expect(org.button('Add division')).toBeVisible();
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
});

test('a lost connection is said where it happened, and trying again recovers', async ({
  page,
  request,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await org.open();
  await controlOrgTree(request, token, { op: 'fail', mode: 'down' });
  await org.toggle('Engineering').click();
  const failed = org.otherRow(/could not be loaded/);
  await expect(failed).toBeVisible();
  await expectNoA11yViolations(page);
  await controlOrgTree(request, token, { op: 'fail', mode: null });
  await failed.click();
  await expect(org.row('Platform')).toBeVisible();
});
