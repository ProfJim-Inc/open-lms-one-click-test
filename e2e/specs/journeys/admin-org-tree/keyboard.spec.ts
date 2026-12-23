import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { OrgTreePage } from '../../../pages/org-tree-page';

test.skip(noMockApi, 'signing in needs the mock API');
test.skip(({ isMobile }) => isMobile, 'a keyboard journey');

test('the whole tree is usable with a keyboard alone', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  const press = (keys: string): Promise<void> => page.keyboard.press(keys);
  await signInAs('it-admin');
  await org.open();

  await test.step('Tab goes to the tree once, then past it', async () => {
    await org.search.focus();
    await press('Tab');
    await expect(org.row('Contractors')).toBeFocused();
    await press('ArrowDown');
    await expect(org.row('Engineering')).toBeFocused();
    await press('Shift+Tab');
    await expect(org.search).toBeFocused();
    await press('Tab');
    await expect(org.row('Engineering')).toBeFocused();
  });

  await test.step('arrows open, enter, leave and close a unit', async () => {
    await press('ArrowRight');
    await expect(org.row('Platform')).toBeVisible();
    await press('ArrowRight');
    await expect(org.row('Platform')).toBeFocused();
    await press('ArrowLeft');
    await expect(org.row('Engineering')).toBeFocused();
    await press('ArrowLeft');
    await expect(org.row('Platform')).toHaveCount(0);
  });

  await test.step('End, Home and typing jump', async () => {
    await press('End');
    await expect(org.row('Support')).toBeFocused();
    await press('Home');
    await expect(org.row('Contractors')).toBeFocused();
    await page.keyboard.type('fin');
    await expect(org.row('Finance')).toBeFocused();
  });

  await test.step('nothing was chosen until Enter', async () => {
    await expect(page).not.toHaveURL(/unit=/);
    await press('Enter');
    await expect(org.card('Finance')).toBeVisible();
    await expect(org.row('Finance')).toHaveAttribute('aria-selected', 'true');
    await expect(org.row('Finance')).toBeFocused();
  });

  await test.step('a dialog gives focus back to the button that opened it', async () => {
    await org.button('Rename').focus();
    await press('Enter');
    await expect(org.nameField).toBeFocused();
    await press('Escape');
    await expect(org.dialog()).toHaveCount(0);
    await expect(org.button('Rename')).toBeFocused();
  });
});
