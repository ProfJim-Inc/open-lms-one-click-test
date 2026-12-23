import { expect, test } from '../../../fixtures/test';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { HOME_HEADING } from '../../../pages/admin-shell-page';

test('an IT admin can return to a draft and finish setup', async ({ page, signInAs }) => {
  test.skip(noMockApi, 'signs in through the mock API');
  await signInAs('new-admin');
  const first = await page.goto('/admin');
  // The first visit opens setup by itself. Going back leaves it for later, with a link.
  await expect(page).toHaveURL('/admin/setup');
  // The server sends the browser on, so Home is never drawn for a moment.
  expect(first?.request().redirectedFrom()?.url()).toMatch(/\/admin$/);
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL('/admin');
  const open = page.getByRole('link', { name: 'Open setup' });
  await expect(open).toBeVisible();
  await page.reload();
  await open.click();
  const next = page.getByRole('button', { name: 'Continue' });
  const password = page.getByRole('radio', { name: /Email and password/ });
  const name = page.getByRole('textbox', { name: /name/i });
  const heading = page.getByRole('heading', { level: 1 });
  const step = async (id: string, number: number) => {
    await expect(page).toHaveURL(`/admin/setup?step=${id}`);
    await expect(page.getByRole('list', { name: `Step ${number} of 4` })).toBeVisible();
    await expect(heading).toBeFocused();
  };

  await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/admin');
  await password.check();
  await next.click();
  await step('name', 2);
  await name.click();
  await name.fill('North School');
  await next.click();
  await step('people', 3);
  await page.goBack();
  await step('name', 2);
  await page.reload();
  await expect(name).toHaveValue('North School');
  await next.click();
  await step('people', 3);
  await page.getByRole('radio', { name: 'Link on first sign-in' }).check();
  await next.click();
  await step('content', 4);
  await page.getByRole('radio', { name: 'Start empty' }).check();
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  const finish = page.getByRole('button', { name: 'Finish setup' });
  await expect(finish).toHaveCSS('transition-duration', '0s');
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoHorizontalOverflow(page);
  }
  await expectSound(page);
  await finish.click();
  await expect(page).toHaveURL('/admin/setup?step=ready');
  await expect(heading).toHaveText('Setup saved for North School');
  await expect(heading).toBeFocused();
  await expect(page.getByRole('link', { name: 'Choose colors and a logo' })).toHaveCount(0);
  await expectSound(page);

  await page.getByRole('link', { name: 'Open sign-in settings' }).click();
  await expect(page).toHaveURL('/admin/settings/sign-in');
  await page.goBack();
  await page.getByRole('link', { name: 'Add a person' }).click();
  await expect(page).toHaveURL('/admin/people/new');
  await page.goBack();
  await page.getByRole('link', { name: 'Go to admin home' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('heading', { name: HOME_HEADING })).toBeVisible();
  await expect(open).toHaveCount(0);
  await page.goto('/admin/setup');
  await expect(password).toBeChecked();
});
