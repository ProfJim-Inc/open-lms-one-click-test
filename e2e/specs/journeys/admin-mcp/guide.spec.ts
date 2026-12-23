import { test, expect } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { AdminShellPage } from '../../../pages/admin-shell-page';

test('an IT admin reads how connecting an assistant works', async ({ page, signInAs }) => {
  await signInAs('it-admin');
  const shell = new AdminShellPage(page);
  await shell.openShell('/admin/settings/mcp');
  const button = page.getByRole('button', { name: 'Guide' });
  await button.press('Enter');
  const guide = page.getByRole('dialog', { name: 'How connecting works' });
  await expect(guide.getByRole('region', { name: 'What you do' })).toBeVisible();
  await expect(guide.getByRole('region', { name: 'What each learner does' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect(button).toBeFocused();
});
