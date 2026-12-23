import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { change } from '../../../helpers/learning';
import { expectTouchTarget } from '../../../helpers/targets';
import { AccountMenuPage } from '../../../pages/account-menu-page';

const LONG = 'Maximiliana-Wilhelmina Featherstonehaugh-Cholmondeley van der Westhuizen'.repeat(2);

/** Where the cursor stands in the field: the same number twice when nothing is selected. */
const cursor = (menu: AccountMenuPage) =>
  menu.field.evaluate(({ selectionStart, selectionEnd }: HTMLInputElement) => [
    selectionStart ?? -1,
    selectionEnd ?? -1,
  ]);

test.describe('the account menu', () => {
  test('a learner changes their own name, and it stays changed', async ({ page, signInAs }) => {
    const menu = new AccountMenuPage(page);
    await signInAs('learner');
    await menu.open();
    await expect(menu.button).toContainText('LW');
    await expect(menu.text('li.wei@example.org')).toBeVisible();
    await expectTouchTarget(menu.nameButton, 'the name');

    await menu.nameButton.click();
    await expect(menu.field).toBeFocused();
    await expect(menu.field).toHaveValue('Li Wei');
    expect(await cursor(menu)).toEqual([6, 6]);
    await menu.field.fill('Mei Lin');
    const refreshed = page.waitForResponse(/[?&]_rsc=/);
    await menu.action('Save').click();

    await expect(menu.text('Mei Lin')).toBeVisible();
    await expect(menu.button).toContainText('ML');
    await expect(menu.said).toHaveText('Your name is now Mei Lin.');
    await expect(menu.nameButton).toBeFocused();

    // A reload would cut the page's own refresh short.
    await (await refreshed).finished();
    await page.reload();
    await expect(menu.button).toContainText('ML');
  });

  test('a person from a directory is offered no change', async ({ page, signInAs }) => {
    const menu = new AccountMenuPage(page);
    await signInAs('directory-learner');
    await menu.open();
    await expect(menu.text('Elena Brandt')).toBeVisible();
    await expect(menu.nameButton).toHaveCount(0);
  });

  test('a save that fails says so and keeps the text; the next one works', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting([/500/]);
    const menu = new AccountMenuPage(page);
    const token = await signInAs('learner');
    await menu.open();
    await menu.nameButton.click();
    await menu.field.fill('Mei Lin');
    await change(request, token, { action: 'fail-names', count: 1 });
    await menu.action('Save').click();
    await expect(menu.problem).toHaveText(
      'Your name was not saved. Check your connection and try again.',
    );
    await expect(menu.field).toHaveValue('Mei Lin');
    await expect(menu.field).toBeFocused();
    await expectNoA11yViolations(page);
    await menu.action('Save').click();
    await expect(menu.text('Mei Lin')).toBeVisible();
  });

  test('quick clicks select none of its text', async ({ page, signInAs }) => {
    const menu = new AccountMenuPage(page);
    const selected = () => page.evaluate(() => String(getSelection()).trim());
    await signInAs('learner');
    await menu.open();
    await menu.text('li.wei@example.org').click({ clickCount: 3 });
    expect(await selected()).toBe('');
    await menu.button.dblclick();
    expect(await selected()).toBe('');
    await expect(menu.panel).toBeVisible();

    await menu.nameButton.dblclick();
    await expect(menu.field).toBeFocused();
    expect(await cursor(menu)).toEqual([6, 6]);
    await menu.field.press('End');
    await menu.field.dblclick();
    const [from = 0, to = 0] = await cursor(menu);
    expect(to, 'a double click in the field itself selects a word').toBeGreaterThan(from);
  });

  test('editing moves nothing above its buttons, and a double Cancel stays in the menu', async ({
    page,
    signInAs,
  }) => {
    const menu = new AccountMenuPage(page);
    const email = menu.text('li.wei@example.org');
    await signInAs('learner');
    await menu.open();
    const [panel, below] = [await menu.panel.boundingBox(), await email.boundingBox()];
    await menu.nameButton.click();
    expect(await email.boundingBox()).toEqual(below);
    const { x, y, width } = (await menu.panel.boundingBox()) ?? {};
    expect({ x, y, width }).toEqual({ x: panel?.x, y: panel?.y, width: panel?.width });

    await expectTouchTarget(menu.action('Save'), 'Save');
    await expectTouchTarget(menu.action('Cancel'), 'Cancel');
    await menu.action('Cancel').dblclick();
    await expect(menu.nameButton).toBeFocused();
    await expect(page).toHaveURL(/\/$/);
  });

  test('fits every screen with a very long name', async ({ page, signInAs }) => {
    const menu = new AccountMenuPage(page);
    await signInAs('learner');
    await menu.open();
    await menu.nameButton.click();
    await menu.field.fill(LONG);
    await menu.action('Save').click();
    await expect(menu.text(LONG)).toBeVisible();
    await atEverySize(page, async () => {
      await expect(menu.action('Sign out')).toBeInViewport({ ratio: 1 });
      await expect(menu.nameButton).toBeInViewport({ ratio: 1 });
    });
  });

  test('fits every screen while the name is a field', async ({ page, signInAs }) => {
    const menu = new AccountMenuPage(page);
    await signInAs('learner');
    await menu.open();
    await menu.nameButton.click();
    await atEverySize(page, async () => {
      await expect(menu.field).toBeInViewport({ ratio: 1 });
      await expect(menu.action('Save')).toBeInViewport({ ratio: 1 });
    });
  });
});
