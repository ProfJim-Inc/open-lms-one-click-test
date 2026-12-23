import { test, expect } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { AdminShellPage } from '../../../pages/admin-shell-page';

const address = 'https://learn.example.org/mcp';

test('a learner copies the address and sees only the permitted guide', async ({
  page,
  context,
  signInAs,
}) => {
  test.skip(noMockApi, 'Uses an isolated mock account');
  await signInAs('learner');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/settings');
  await expect(page.getByText('MCP connections', { exact: true })).toBeVisible();
  const url = page.getByText(address, { exact: true });
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await url.click();
  await expect(url).not.toBeFocused();
  await expect(url).toHaveCSS('user-select', 'text');
  await expect(url).toHaveCSS('outline-style', 'none');
  await expect(url).toHaveCSS('box-shadow', 'none');
  await expect(page.getByRole('main')).toContainText('ChatGPT');
  await expect(page.getByRole('main')).not.toContainText('Claude');
  await expectNoA11yViolations(page);
  const copy = page.getByRole('button', { name: /copy/i });
  await copy.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
});

test('admin changes determine which guides learners can open', async ({ page, signInAs }) => {
  test.skip(noMockApi, 'Uses an isolated mock account');
  test.slow(); // Five admin saves, each checked in a fresh learner view.
  const change = async (name: string) => {
    await signInAs('it-admin');
    await new AdminShellPage(page).openShell('/admin/settings/mcp');
    await page.getByRole('switch', { name }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: /^Turn (on|off)$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await signInAs('learner');
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  };
  await change('Claude');
  await expectNoA11yViolations(page);
  for (const name of ['ChatGPT', 'Claude']) {
    const guide = page.getByRole('button', { name, exact: true });
    await guide.click();
    await expect(guide).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  }
  const size = page.viewportSize();
  if (size && size.width > 768) {
    for (const width of [320, 768, 1366, 1920, 2560]) {
      await page.setViewportSize({ width, height: size.height });
      await expectNoHorizontalOverflow(page);
      await expect(page.getByText(address, { exact: true })).toBeVisible();
    }
    await page.setViewportSize(size);
  }
  await change('ChatGPT');
  await expect(page.getByRole('main')).toContainText('Claude');
  await expect(page.getByRole('main')).not.toContainText('ChatGPT');
  await change('Organisation access');
  await expect(page.getByText('MCP connections', { exact: true })).toHaveCount(0);
  await expect(page.getByText(address, { exact: true })).toHaveCount(0);
  await change('Organisation access');
  await expect(page.getByText(address, { exact: true })).toBeVisible();
  await change('Claude');
  await expect(page.getByText('MCP connections', { exact: true })).toHaveCount(0);
  await expect(page.getByText(address, { exact: true })).toHaveCount(0);
});
