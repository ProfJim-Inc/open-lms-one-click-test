import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { controlOrgTree } from '../../../helpers/org-tree-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { UNITS } from '../../../mock-api/org-tree-data';
import { OrgTreePage } from '../../../pages/org-tree-page';

// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';
const ALERT = 'alertdialog';

test.skip(noMockApi, 'signing in needs the mock API');

test('an admin adds a person to a team, then removes them', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('admin');
  await org.open(UNITS.web);
  await expect(org.people).toHaveCount(8);

  await test.step('add: found by name, and asked first', async () => {
    if (isMobile) {
      await expectTouchTarget(org.addPeople, 'add people');
    }
    await org.pickPerson('mbeki', 'Grace Mbeki');
    await expect(org.dialog(ALERT)).toContainText('Add Grace Mbeki to Web?');
    await expectNoA11yViolations(page);
    await org.dialogButton('Add to unit', ALERT).click();
    await expect(org.said('Grace Mbeki is now in this unit.')).toBeVisible();
    await expect(org.people).toHaveCount(9);
    await expect(org.card('Web')).toContainText('9 people in it');
  });

  await test.step('remove: the question says what it does, and Cancel keeps them', async () => {
    const remove = org.removeFromUnit('Grace Mbeki');
    if (isMobile) {
      await expectTouchTarget(remove, 'remove from unit');
    }
    await remove.click();
    await expect(org.dialog(ALERT)).toContainText('Remove Grace Mbeki from Web?');
    await expect(org.dialog(ALERT)).toContainText(
      'if it is the only unit they are in, they will be in none until someone adds them to one',
    );
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
    await org.dialogButton('Cancel', ALERT).click();
    await expect(remove).toBeFocused();
    await expect(org.people).toHaveCount(9);
  });

  await test.step('remove: the list and the counts follow, and the keyboard keeps its place', async () => {
    await org.removeFromUnit('Grace Mbeki').click();
    await org.dialogButton('Remove from unit', ALERT).click();
    await expect(org.said('Grace Mbeki was removed from this unit.')).toBeVisible();
    await expect(org.people).toHaveCount(8);
    await expect(org.card('Web')).toContainText('8 people in it');
    await expect(org.peopleList).toBeFocused();
    await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});

test('the tree counts a team again after its people change', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'on a phone the card takes the place of the tree');
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.web);
  await expect(org.row('Web')).toContainText('8 people');
  await org.pickPerson('mbeki', 'Grace Mbeki');
  await org.dialogButton('Add to unit', ALERT).click();
  await expect(org.row('Web')).toContainText('9 people');
});

test('a place a sync made stays: no way to remove it, and a place made both ways stays listed', async ({
  page,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.contractors);
  await expect(org.people).toHaveCount(4);
  await expect(org.removeFromUnit()).toHaveCount(0);

  await org.open(UNITS.helpDesk);
  await org.peopleSearch.fill('farid.fofanah.101');
  await expect(org.people).toHaveCount(1);
  await org.removeFromUnit('Farid Fofanah').click();
  await expect(org.dialog(ALERT)).toContainText(
    'Your identity provider also keeps them in this unit',
  );
  await org.dialogButton('Remove from unit', ALERT).click();
  await expect(
    org.said(/no longer placed here by hand, but your identity provider still keeps them/),
  ).toBeVisible();
  await expect(org.people).toHaveCount(1);
  await expect(org.removeFromUnit()).toHaveCount(0);
});

test('a deactivated person is not offered to a team', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  await signInAs('admin');
  await org.open(UNITS.web);
  await org.pickPerson('petrova', 'Elena Petrova');
  await expect(org.main.getByRole('alert')).toContainText('deactivated');
  await expect(org.dialog(ALERT)).toHaveCount(0);
});

test('when no clear answer comes the page says so, and reads the team again when asked', async ({
  page,
  request,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('admin');
  await org.open(UNITS.web);
  await org.removeFromUnit().first().click();
  await controlOrgTree(request, token, { op: 'fail', mode: 'down' });
  await org.dialogButton('Remove from unit', ALERT).click();
  const problem = org.main.getByRole('alert');
  await expect(problem).toContainText('We did not get a clear answer');
  await expect(org.dialog(ALERT)).toHaveCount(0);
  await controlOrgTree(request, token, { op: 'fail', mode: null });
  await problem.getByRole('button', { name: 'Reload' }).click();
  await expect(problem).toHaveCount(0);
  await expect(org.people).toHaveCount(8);
});

test('a long team loads page by page, and the keyboard lands on the first new person', async ({
  page,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.helpDesk);
  await expect(org.people).toHaveCount(25);
  await org.button('Show more people').click();
  await expect(org.people).toHaveCount(50);
  await expect(org.button('Show more people')).toBeFocused();
  await org.button('Show more people').click();
  await expect(org.people).toHaveCount(64);
  await expect(org.button('Show more people')).toHaveCount(0);
  await expect(org.people.nth(50).getByRole('link')).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await expectNoA11yViolations(page);
});
