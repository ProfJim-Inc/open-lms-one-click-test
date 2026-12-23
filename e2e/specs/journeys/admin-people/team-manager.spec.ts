import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { FIXTURES } from '../../../mock-api/people-data';
import { AdminShellPage } from '../../../pages/admin-shell-page';
import { PeoplePage } from '../../../pages/people-page';

// Engineering and the three teams below it, in the mock organisation.
const MY_PEOPLE = 22;
const TITLE = 'Your people';
const MINE = 'The people in the teams you manage.';
const REFUSED = 'You do not have access to this page';
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

test.skip(noMockApi, 'signing in needs the mock API');

test('a manager over one team sees the people of their teams, and can change nothing', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const people = new PeoplePage(page);
  const shell = new AdminShellPage(page);
  await signInAs('unit-manager');
  const response = await people.openList();
  expect(response?.status()).toBe(200);

  await test.step('the list is theirs, and says so', async () => {
    await expect(people.heading(TITLE)).toBeVisible();
    await expect(people.main.getByText(MINE)).toBeVisible();
    await expect(people.people).toHaveCount(MY_PEOPLE);
    if (!isMobile) {
      expect(await shell.menuLabels()).toEqual(['Home', 'People', 'Teams', 'Analytics']);
    }
  });

  await test.step('nothing offers a change, or a way to groups', async () => {
    await expect(people.inviteButton).toHaveCount(0);
    await expect(people.link('Groups')).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });

  await test.step('a search stays inside their teams', async () => {
    await people.search.fill('asha rao');
    await expect(people.main.getByText('No one matches that search')).toBeVisible();
    await people.search.fill('');
    await expect(people.people).toHaveCount(MY_PEOPLE);
  });

  await test.step('one of their people opens, read only', async () => {
    const first = people.people.first();
    const name = (await first.textContent()) ?? '';
    await first.click();
    await expect(page).toHaveURL(/\/admin\/people\/b{8}-/);
    await expect(people.main.getByRole('heading', { level: 1 })).toBeVisible();
    expect(name).not.toBe('');
    await expect(people.main.getByRole('switch')).toHaveCount(0);
    await expect(people.button('Deactivate')).toHaveCount(0);
    await expect(people.link('Change on Roles')).toHaveCount(0);
    await expect(people.main.getByText(RAW_API_TEXT)).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});

test('what is outside their teams stays closed to a manager over one team', async ({
  page,
  signInAs,
}) => {
  const people = new PeoplePage(page);
  const shell = new AdminShellPage(page);
  await signInAs('unit-manager');

  await people.openPerson(FIXTURES.plain);
  await expect(people.main.getByText('Nobody is at this address')).toBeVisible();

  for (const path of ['/admin/people/groups', '/admin/people/new', '/admin/roles']) {
    await shell.open(path);
    await expect(shell.heading(REFUSED)).toBeVisible();
  }
  await expect(people.main.getByText(RAW_API_TEXT)).toHaveCount(0);
});

test('their people list fits every size', async ({ page, signInAs }) => {
  const people = new PeoplePage(page);
  await signInAs('unit-manager');
  await people.openList();
  await atEverySize(page, async () => {
    await expect(people.heading(TITLE)).toBeVisible();
    await expect(people.main.getByText(MINE)).toBeVisible();
  });
});

test('an admin reads the teams a person manages, and where to change them', async ({
  page,
  signInAs,
}) => {
  const people = new PeoplePage(page);
  await signInAs('admin');
  await people.openPerson(FIXTURES.plain);
  const roles = people.section('Roles');
  await expect(roles.getByRole('list', { name: 'Manager over' }).getByRole('listitem')).toHaveText([
    'Operations',
  ]);
  await expect(roles.getByRole('link', { name: 'Change on Roles' })).toHaveAttribute(
    'href',
    '/admin/roles',
  );
  await atEverySize(page, async () => {
    await expect(roles.getByText('Manager over')).toBeVisible();
  });

  await people.openPerson(FIXTURES.invited);
  await expect(people.section('Roles').getByText('No roles over a team.')).toBeVisible();
});

test('the list can be narrowed to learners', async ({ page, signInAs, isMobile }) => {
  const people = new PeoplePage(page);
  await signInAs('it-admin');
  await people.openList();
  if (isMobile) {
    await people.roleSelect.click();
    await people.option('Learner').click();
  } else {
    await people.roleChoice('Learners').click();
  }
  await expect(page).toHaveURL(/role=none/);
  await expect(people.person('Ben Carter')).toBeVisible();
  // Holds manager over Operations and no other role: not only a learner.
  await people.search.fill('grace mbeki');
  await expect(people.main.getByText('No one matches', { exact: false }).first()).toBeVisible();
});
