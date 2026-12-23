import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { UNITS } from '../../../mock-api/org-tree-data';
import { OrgTreePage } from '../../../pages/org-tree-page';

test.skip(noMockApi, 'signing in needs the mock API');

test('an admin goes from a unit to where its managers are changed', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('admin');
  await org.open(UNITS.operations);
  await expect(org.managers).toHaveCount(2);
  if (isMobile) {
    await expectTouchTarget(org.toRoles, 'to the roles page');
  }
  await expectNoA11yViolations(page);
  await org.toRoles.click();
  await expect(page).toHaveURL(
    new RegExp(`/admin/roles\\?unit=${UNITS.operations}#managers-over-a-unit$`),
  );
  const managers = page.getByRole('list', { name: 'Managers of Operations' });
  await expect(managers.getByRole('listitem')).toHaveCount(2);
  // The part of the page it was sent to, not the top of it.
  await expect(page.getByRole('heading', { name: 'Managers over a unit' })).toBeInViewport();
});
