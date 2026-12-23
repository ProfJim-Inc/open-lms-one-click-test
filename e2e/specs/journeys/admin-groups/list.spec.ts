import { expect, test } from '../../../fixtures/test';
import { CURSOR_PAST_THE_END } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { GROUP_FIXTURES } from '../../../mock-api/groups-data';
import { GroupsPage } from '../../../pages/groups-page';
import { PeoplePage } from '../../../pages/people-page';

const HTTP_OK = 200;
const PAGE_SIZE = 50;

test.describe('the groups list', () => {
  test('an IT admin goes from people to groups and pages through them', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await new PeoplePage(page).openList();

    await test.step('the tab above the people list leads to the groups', async () => {
      await groups.tab('Groups').click();
      await expect(page).toHaveURL(/\/admin\/people\/groups$/);
      await expect(groups.tab('Groups')).toHaveAttribute('aria-selected', 'true');
      await expect(groups.groups).toHaveCount(PAGE_SIZE);
      await expect(groups.groups.first()).toHaveText(/All staff/);
      await expect(groups.main.getByText('50 groups on this page')).toBeVisible();
      await expectSound(page);
    });

    await test.step('each group says who keeps it and how many people are in it', async () => {
      const row = isMobile ? 'listitem' : 'row';
      const synced = groups.results.getByRole(row).filter({ hasText: 'Engineering' });
      await expect(synced).toContainText('Kept by sync');
      await expect(synced).toContainText('4 people');
    });

    await test.step('every control is big enough for a thumb', async () => {
      if (!isMobile) {
        return;
      }
      await expectTouchTarget(groups.tab('People'), 'the people tab');
      await expectTouchTarget(groups.search, 'search');
      await expectTouchTarget(groups.newButton, 'new group');
      await expectTouchTarget(groups.groups.first(), 'a group');
      await expectTouchTarget(groups.button('Next'), 'next page');
    });

    await test.step('Next and Previous move through the groups, and focus follows', async () => {
      await groups.button('Next').click();
      await expect(page).toHaveURL(/after=/);
      await expect(groups.results).toBeFocused();
      await expect(groups.button('Next')).toBeDisabled();
      await groups.button('Previous').click();
      await expect(groups.groups.first()).toHaveText(/All staff/);
    });
  });

  test('a search is in the address, and says when nothing matches', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openList();

    await groups.search.fill('book');
    await expect(page).toHaveURL(/\?q=book$/);
    await expect(groups.groups).toHaveCount(1);
    await expect(groups.search).toBeFocused();

    await groups.search.fill('no such group');
    await expect(groups.main.getByText('No groups match that search')).toBeVisible();
    await expectSound(page);
    await groups.link('Clear search').click();
    await expect(groups.groups).toHaveCount(PAGE_SIZE);
    await expect(groups.search).toHaveValue('');
  });

  test('a page link that no longer works says so instead of failing', async ({
    page,
    signInAs,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');

    await groups.openList('?after=not-a-cursor');
    await expect(groups.main.getByText(/That page link no longer works/)).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/people\/groups$/);

    await groups.openList(`?after=${CURSOR_PAST_THE_END}`);
    await expect(groups.main.getByText('No more groups')).toBeVisible();
    await groups.link('Go to the first page').click();
    await expect(groups.groups).toHaveCount(PAGE_SIZE);
  });

  test('a manager can read groups but is offered nothing that changes them', async ({
    page,
    signInAs,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('manager');
    await groups.openList();
    await expect(groups.groups).toHaveCount(PAGE_SIZE);
    await expect(groups.newButton).toHaveCount(0);

    await test.step('a group is read only, and says why', async () => {
      await groups.openGroup(GROUP_FIXTURES.byHand);
      await expect(groups.main.getByText(/You can see groups but not change them/)).toBeVisible();
      await expect(groups.members).toHaveCount(3);
      const changes = groups.main.getByRole('button', { name: /Edit|Remove|Delete|Add/ });
      await expect(changes).toHaveCount(0);
      await expectSound(page);
    });

    await test.step('the new group page, typed by hand, is refused', async () => {
      const response = await groups.openNew();
      expect(response?.status()).toBe(HTTP_OK);
      await expect(groups.heading('You do not have access to this page')).toBeVisible();
      await expect(groups.main.getByRole('textbox')).toHaveCount(0);
    });
  });

  test('a person with no admin access sees no groups', async ({ page, signInAs }) => {
    await signInAs('learner');
    await page.goto('/admin/people/groups');
    await expect(
      page.getByRole('heading', { level: 1, name: 'You do not have admin access' }),
    ).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveCount(0);
  });
});
