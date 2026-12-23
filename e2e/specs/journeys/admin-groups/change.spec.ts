import { expect, test } from '../../../fixtures/test';
import { controlPeople } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { GROUP_FIXTURES } from '../../../mock-api/groups-data';
import { GroupsPage } from '../../../pages/groups-page';

const NAME_TAKEN = 'Another group already has this name. Choose a different one.';

test.describe('making and changing a group', () => {
  test('an IT admin makes a group, renames it and deletes it', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openList();
    await groups.newButton.click();

    await test.step('no name is refused before anything is sent, and focus goes there', async () => {
      await groups.makeButton.click();
      await expect(
        groups.newDialog.getByText(
          'Give the group a name of up to 200 characters, with no hidden ones.',
        ),
      ).toBeVisible();
      await expect(groups.newField('Name')).toBeFocused();
      await expectSound(page);
    });

    await test.step('a name another group has is refused beside the field', async () => {
      await groups.newField('Name').fill('book club');
      await groups.newField('Description').fill('For new joiners.');
      await groups.makeButton.click();
      await expect(groups.newDialog.getByText(NAME_TAKEN)).toBeVisible();
      await expect(groups.newField('Name')).toBeFocused();
      await expect(groups.newField('Description')).toHaveValue('For new joiners.');
    });

    await test.step('a free name makes the group and shows it', async () => {
      await groups.newField('Name').fill('Autumn joiners');
      await groups.makeButton.click();
      await expect(groups.heading('Autumn joiners')).toBeVisible();
      await expect(groups.main.getByText(/The group was made/)).toBeVisible();
      await expect(groups.main.getByText('Nobody is in this group yet')).toBeVisible();
      await expect(page).not.toHaveURL(/created/);
      await expectSound(page);
    });

    await test.step('a new name is saved, and focus returns to Edit', async () => {
      await groups.button('Edit').click();
      await groups.field('Name').fill('Winter joiners');
      await groups.button('Save').click();
      await expect(groups.heading('Winter joiners')).toBeVisible();
      await expect(groups.section('Details').getByText('Saved.')).toBeVisible();
      await expect(groups.button('Edit')).toBeFocused();
    });

    await test.step('deleting asks first, and Escape keeps the group', async () => {
      await groups.button('Delete group').click();
      await expect(groups.dialog).toContainText('Delete Winter joiners?');
      await expect(groups.dialogButton('Cancel')).toBeFocused();
      await expectSound(page);
      await page.keyboard.press('Escape');
      await expect(groups.dialog).toHaveCount(0);
      await expect(groups.button('Delete group')).toBeFocused();
    });

    await test.step('confirming deletes it and says so on the list', async () => {
      await groups.button('Delete group').click();
      await groups.dialogButton('Delete group').click();
      await expect(groups.main.getByText(/The group was deleted/)).toBeVisible();
      await expect(page).toHaveURL(/\/admin\/people\/groups$/);
      await groups.search.fill('winter');
      await expect(groups.main.getByText('No groups match that search')).toBeVisible();
    });
  });

  test('the new group page makes a group too', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openNew();
    await expect(groups.heading('New group')).toBeVisible();
    await expectSound(page);
    await groups.field('Name').fill('Night shift');
    await groups.button('Make group').click();
    await expect(groups.heading('Night shift')).toBeVisible();
  });

  test('a group deleted by someone else says so when it is changed', async ({
    page,
    signInAs,
    request,
  }) => {
    const groups = new GroupsPage(page);
    const token = await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.empty);
    await expect(groups.heading('Empty group')).toBeVisible();
    await controlPeople(request, token, { op: 'removeGroup', id: GROUP_FIXTURES.empty });

    await groups.button('Edit').click();
    await groups.field('Name').fill('Too late');
    await groups.button('Save').click();
    await expect(groups.heading('This group no longer exists')).toBeVisible();
    await expectSound(page);
    await groups.link('Back to groups').click();
    await expect(groups.search).toBeVisible();
  });

  test('a group a course enrols through is not deleted, and the page says what to do first', async ({
    page,
    signInAs,
    request,
  }) => {
    const groups = new GroupsPage(page);
    const token = await signInAs('it-admin');
    const id = GROUP_FIXTURES.byHand;
    await controlPeople(request, token, { op: 'editGroup', id, patch: { inUse: true } });
    await groups.openGroup(id);
    await groups.button('Delete group').click();
    await groups.dialogButton('Delete group').click();
    await expect(groups.alert).toContainText(
      'Take each of them away first, on its own page under "Assigned to".',
    );
    await expect(groups.heading('Book club')).toBeVisible();
    await expectSound(page);
  });

  test('a group a sync takes over while it is open can no longer be edited', async ({
    page,
    signInAs,
    request,
  }) => {
    const groups = new GroupsPage(page);
    const token = await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.empty);
    await groups.button('Edit').click();
    await controlPeople(request, token, {
      op: 'editGroup',
      id: GROUP_FIXTURES.empty,
      patch: { source: 'scim' },
    });
    await groups.field('Name').fill('Too late');
    await groups.button('Save').click();
    await expect(groups.main.getByText(/Your identity provider keeps this group/)).toBeVisible();
    await expect(groups.alert).toContainText('A sync keeps this group now');
    await expect(groups.heading('Empty group')).toBeVisible();
    await expect(groups.button('Edit')).toHaveCount(0);
    await expect(groups.button('Delete group')).toHaveCount(0);
  });

  test('the server being down is said plainly, and trying again works', async ({
    page,
    signInAs,
    request,
  }) => {
    const groups = new GroupsPage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'fail', mode: 'down' });
    await groups.openList();
    await expect(groups.groups).toHaveCount(0);
    await expect(groups.button('Try again')).toBeVisible();
    await expect(groups.search).toBeVisible();
    await expectSound(page);
    await controlPeople(request, token, { op: 'fail', mode: null });
    await groups.button('Try again').click();
    await expect(groups.groups.first()).toBeVisible();

    await test.step('a change that got no answer does not claim it failed', async () => {
      await groups.openGroup(GROUP_FIXTURES.empty);
      await groups.button('Edit').click();
      await groups.field('Name').fill('Quiet group');
      await controlPeople(request, token, { op: 'fail', mode: 'down' });
      await groups.button('Save').click();
      await expect(groups.main.getByText(/we do not know whether this was saved/)).toBeVisible();
    });
  });

  test('every control of a group is big enough for a thumb', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.skip(!isMobile, 'only a touch screen needs it');
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.byHand);
    await expectTouchTarget(groups.link('Groups'), 'back to groups');
    await expectTouchTarget(groups.button('Edit'), 'edit');
    await expectTouchTarget(groups.picker, 'the people picker');
    await expectTouchTarget(groups.button('Add to group'), 'add to group');
    await expectTouchTarget(groups.member('Grace Mbeki'), 'a member');
    await expectTouchTarget(groups.button('Remove Grace Mbeki'), 'remove');
    await expectTouchTarget(groups.button('Delete group'), 'delete group');
  });
});
