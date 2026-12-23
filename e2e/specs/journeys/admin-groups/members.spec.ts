import { expect, test } from '../../../fixtures/test';
import { expectSound } from '../../../helpers/sound';
import { GROUP_FIXTURES } from '../../../mock-api/groups-data';
import { GroupsPage } from '../../../pages/groups-page';

const PAGE_SIZE = 50;

test.describe('the people in a group', () => {
  test('an IT admin adds a person, then removes them', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.byHand);
    await expect(groups.members).toHaveCount(3);

    await test.step('adding nobody asks for a person', async () => {
      await groups.button('Add to group').click();
      await expect(groups.main.getByText('Choose a person to add.')).toBeVisible();
    });

    await test.step('the picker finds a person and adding shows them in the list', async () => {
      await groups.pick('li.wei', /Li Wei/);
      await expectSound(page);
      await groups.button('Add to group').click();
      await expect(groups.main.getByText('Li Wei was added.')).toBeVisible();
      await expect(groups.member('Li Wei')).toBeVisible();
      await expect(groups.section('Details').getByText('4 people')).toBeVisible();
    });

    await test.step('a person already in the group is said to be', async () => {
      await groups.pick('li.wei', /Li Wei/);
      await groups.button('Add to group').click();
      await expect(groups.main.getByText('Li Wei was already in this group.')).toBeVisible();
      await expect(groups.members).toHaveCount(4);
    });

    await test.step('a deactivated person is listed but cannot be chosen', async () => {
      await groups.picker.click();
      await groups.pickerSearch.fill('petrova');
      await expect(groups.option(/Elena Petrova/)).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Escape');
    });

    await test.step('Cancel keeps the person, and focus returns to their button', async () => {
      await groups.button('Remove Li Wei').click();
      await expect(groups.dialog).toContainText('Remove Li Wei from this group?');
      await expectSound(page);
      await groups.dialogButton('Cancel').click();
      await expect(groups.button('Remove Li Wei')).toBeFocused();
    });

    await test.step('removing takes them out, and focus stays in the list', async () => {
      await groups.button('Remove Li Wei').click();
      await groups.dialogButton('Remove').click();
      await expect(groups.main.getByText('Li Wei was removed from this group.')).toBeVisible();
      await expect(groups.members).toHaveCount(3);
      await expect(groups.memberResults).toBeFocused();
    });
  });

  test('a large group is searched and paged', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.large);
    await expect(groups.section('Details').getByText('120 people')).toBeVisible();
    await expect(groups.members).toHaveCount(PAGE_SIZE);
    const first = (await groups.members.first().textContent()) ?? '';

    await groups.button('Next').click();
    await expect(page).toHaveURL(/after=/);
    await expect(groups.memberResults).toBeFocused();
    await expect(groups.members.first()).not.toHaveText(first);
    await groups.button('Next').click();
    await expect(groups.button('Next')).toBeDisabled();
    await expect(groups.members).toHaveCount(20);

    await groups.memberSearch.fill('sato');
    await expect(page).toHaveURL(/\?q=sato$/);
    await expect(groups.members.first()).toHaveText(/Sato/);
    await groups.memberSearch.fill('nobody here');
    await expect(groups.main.getByText('No members match that search')).toBeVisible();
    await expectSound(page);
    await groups.link('Clear search').click();
    await expect(groups.members).toHaveCount(PAGE_SIZE);
  });

  test('a group a sync keeps is read only, except people added by hand', async ({
    page,
    signInAs,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.synced);

    await test.step('it says who keeps it, and offers no edit, add or delete', async () => {
      await expect(groups.main.getByText(/Your identity provider keeps this group/)).toBeVisible();
      await expect(groups.section('Details').getByText('Kept by sync')).toBeVisible();
      await expect(groups.button('Edit')).toHaveCount(0);
      await expect(groups.picker).toHaveCount(0);
      await expect(groups.section('Delete group')).toHaveCount(0);
      await expectSound(page);
    });

    await test.step('only people added by hand can be removed', async () => {
      await expect(groups.members).toHaveCount(4);
      await expect(groups.button('Remove Grace Mbeki')).toHaveCount(0);
      await groups.button('Remove Ben Carter').click();
      await groups.dialogButton('Remove').click();
      await expect(groups.members).toHaveCount(3);
    });

    await test.step('a person the sync also holds stays, and the page says why', async () => {
      await groups.button('Remove Farid Haddad').click();
      await groups.dialogButton('Remove').click();
      await expect(groups.alert).toContainText('a sync still keeps them in this group');
      await expect(groups.member('Farid Haddad')).toBeVisible();
      await expect(groups.button('Remove Farid Haddad')).toHaveCount(0);
    });
  });
});
