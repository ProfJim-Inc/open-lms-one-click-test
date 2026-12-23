import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { noMockApi } from '../../../helpers/mock-api';
import { controlOrgTree, orgTreeRequests } from '../../../helpers/org-tree-api';
import { COURSES } from '../../../mock-api/courses-data';
import { UNITS } from '../../../mock-api/org-tree-data';
import { FIXTURES } from '../../../mock-api/people-data';
import { MOCK_API_PORT } from '../../../mock-api/personas';
import { OrgTreePage } from '../../../pages/org-tree-page';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

test.skip(noMockApi, 'signing in needs the mock API');

test('an admin adds a division, renames it past a taken name, then deletes it', async ({
  page,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open();

  await test.step('add', async () => {
    await org.button('Add division').click();
    await expectNoA11yViolations(page);
    await org.dialogButton('Add').click();
    await expect(org.dialog().getByText('Give the unit a name.')).toBeVisible();
    await expect(org.nameField).toBeFocused();
    await org.nameField.fill('Legal');
    await org.dialogButton('Add').click();
    await expect(org.dialog()).toHaveCount(0);
    await expect(org.card('Legal')).toBeVisible();
  });

  await test.step('rename: a taken name is refused and kept in the field', async () => {
    await org.button('Rename').click();
    await org.nameField.fill('support');
    await org.dialogButton('Save name').click();
    await expect(org.dialog().getByRole('alert')).toContainText('already has this name');
    await expect(org.nameField).toHaveValue('support');
    await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
    await org.nameField.fill('Legal and risk');
    await org.dialogButton('Save name').click();
    await expect(org.card('Legal and risk')).toBeVisible();
  });

  await test.step('delete: asked first, and Cancel keeps it', async () => {
    await org.button('Delete').click();
    await expectNoA11yViolations(page);
    await org.dialogButton('Cancel', 'alertdialog').click();
    await expect(org.card('Legal and risk')).toBeVisible();
    await org.button('Delete').click();
    await org.dialogButton('Delete unit', 'alertdialog').click();
    await expect(org.said('Legal and risk deleted.')).toHaveCount(1);
    await expect(org.tree).toBeVisible();
    await expect(org.row('Legal and risk')).toHaveCount(0);
  });
});

test('a move into its own part of the tree is refused, and a sound one lands', async ({
  page,
  request,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await org.open(UNITS.sales);
  await org.button('Move').click();

  await test.step('places inside it are closed off, with the reason', async () => {
    await org.placeSearch.fill('enterprise');
    await expect(org.place(/^Enterprise/)).toHaveAttribute('aria-disabled', 'true');
    await expect(
      org.dialog().getByText('A unit cannot go under itself or inside itself'),
    ).toBeVisible();
    await expect(org.dialogButton('Move unit')).toBeDisabled();
    await expectNoA11yViolations(page);
  });

  await test.step('a cycle someone else makes meanwhile is refused by the API', async () => {
    await org.placeSearch.fill('finance');
    await org.place(/^Finance/).click();
    await controlOrgTree(request, token, {
      op: 'edit',
      id: UNITS.finance,
      patch: { parentId: UNITS.sales },
    });
    await org.dialogButton('Move unit').click();
    await expect(org.dialog().getByRole('alert')).toContainText('cannot go under itself');
    await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
  });

  await test.step('another place works, and the tree shows it there', async () => {
    await org.placeSearch.fill('engineering');
    await org.place(/^Engineering/).click();
    await org.dialogButton('Move unit').click();
    await expect(org.dialog()).toHaveCount(0);
    await expect(org.said('Sales moved. It is now here: Engineering.')).toHaveCount(1);
    await expect(org.card('Sales')).toContainText('Engineering');
    if (isMobile) {
      await org.back.click();
    }
    await expect(org.row('Sales')).toHaveAttribute('aria-level', '2');
  });
});

test('a unit someone else moved is drawn once, where it is now', async ({
  page,
  request,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'the tree is the same; the wide layout keeps it on screen');
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await org.open();
  await expect(org.row('Finance')).toBeVisible();
  await controlOrgTree(request, token, {
    op: 'edit',
    id: UNITS.finance,
    patch: { parentId: UNITS.sales },
  });
  await org.toggle('Sales').click();
  await expect(org.row('Finance')).toHaveCount(1);
  await expect(org.row('Finance')).toHaveAttribute('aria-level', '2');
});

test('a unit in use is not deleted, and the reasons are named', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.engineering);
  await org.button('Delete').click();
  const dialog = org.dialog('alertdialog');
  await expect(dialog).toContainText('Engineering cannot be deleted yet');
  await expect(dialog).toContainText('2 units under it, 3 people in it and someone who manages it');
  await expect(dialog).toContainText('on the Roles page, under "Managers over a unit"');
  await expect(org.dialogButton('Delete unit', 'alertdialog')).toHaveCount(0);
  await expectNoA11yViolations(page);
  await org.dialogButton('Close', 'alertdialog').click();
  await expect(dialog).toHaveCount(0);
  await expect(org.button('Delete')).toBeFocused();
  await expect(org.card('Engineering')).toBeVisible();
});

test('a unit only its manager keeps cannot be deleted, which the API says and the page repeats', async ({
  page,
  request,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await org.open(UNITS.facilities);
  // Given behind the page's back, so the card does not list the manager yet.
  await page.request.put(
    `${MOCK_API_URL}/org-units/${UNITS.facilities}/roles/manager/people/${FIXTURES.plain}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  await org.button('Delete').click();
  await org.dialogButton('Delete unit', 'alertdialog').click();
  await expect(org.dialog('alertdialog').getByRole('alert')).toContainText(
    'someone who manages it',
  );
  await expect(org.dialogButton('Delete unit', 'alertdialog')).toHaveCount(0);
  await org.dialogButton('Close', 'alertdialog').click();
  expect(await orgTreeRequests(request, token)).toContain(`DELETE /org-units/${UNITS.facilities}`);
});

test('a team with a course and a sign-in group on it says both, and where each is removed', async ({
  page,
  signInAs,
}) => {
  const org = new OrgTreePage(page);
  const headers = { authorization: `Bearer ${await signInAs('it-admin')}` };
  const add = async (path: string, data: object): Promise<string> => {
    const made = await page.request.post(`${MOCK_API_URL}${path}`, { headers, data });
    expect(made.status()).toBe(201);
    return `${MOCK_API_URL}${path}/${((await made.json()) as { id: string }).id}`;
  };
  const orgUnitId = UNITS.facilities;
  const made = [
    await add(`/courses/${COURSES.link}/enrolment-rules`, {
      target: { kind: 'unit', orgUnitId, includeDescendants: false },
    }),
    await add('/admin/group-role-mappings', {
      groupPath: '/Caretakers',
      role: 'manager',
      orgUnitId,
    }),
  ];
  await org.open(orgUnitId);
  const dialog = org.dialog('alertdialog');

  await test.step('the refusal names both, and does not ask to try again', async () => {
    await org.button('Delete').click();
    await org.dialogButton('Delete unit', 'alertdialog').click();
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText(
      'courses assigned to it and sign-in groups that give a role over it',
    );
    await expect(alert).toContainText('on each course\'s page, under "Assigned to"');
    await expect(alert).toContainText('in the sign-in settings, under "Groups to roles"');
    await expect(alert).not.toContainText('Try again');
    await expect(org.dialogButton('Delete unit', 'alertdialog')).toHaveCount(0);
    await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
    await expectNoA11yViolations(page);
    await org.dialogButton('Close', 'alertdialog').click();
  });

  await test.step('with both gone, the team can be deleted', async () => {
    for (const url of made) {
      expect((await page.request.delete(url, { headers })).ok()).toBe(true);
    }
    await org.button('Delete').click();
    await org.dialogButton('Delete unit', 'alertdialog').click();
    await expect(org.said('Facilities deleted.')).toHaveCount(1);
  });
});

test('a move past the deepest level says the limit', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.engineering);
  await org.button('Move').click();
  await org.placeSearch.fill('Ledger level 14');
  await org.place(/^Ledger level 14/).click();
  await org.dialogButton('Move unit').click();
  await expect(org.dialog().getByRole('alert')).toContainText(
    'The tree can be at most 16 levels deep',
  );
  await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
});

test('a unit a sync keeps offers no rename, move or delete', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.contractors);
  await expect(org.card('Contractors')).toContainText('kept by your identity provider');
  await expect(org.button('Add under it')).toBeVisible();
  for (const name of ['Rename', 'Move', 'Delete']) {
    await expect(org.button(name)).toHaveCount(0);
  }
});
