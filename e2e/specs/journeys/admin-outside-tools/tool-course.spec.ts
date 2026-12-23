import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { AdminShellPage } from '../../../pages/admin-shell-page';
import { CoursesPage } from '../../../pages/courses-page';

const TOOL = 'Practice coach';
const COURSE = 'Hard conversations';

const nameField = (page: Page) => page.getByRole('textbox', { name: /^Course name/ });
const toolField = (page: Page) => page.getByRole('combobox', { name: 'Outside tool' });

test.describe('a course from an outside tool', () => {
  test('is made from the tool in Settings, then published', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    const shell = new AdminShellPage(page);
    await shell.openShell('/admin/settings/outside-tools');
    await page.getByRole('button', { name: `Actions for ${TOOL}` }).click();
    await page.getByRole('menuitem', { name: 'Make a course' }).click();
    await expect(shell.heading('New course from an outside tool')).toBeVisible();
    await expect(toolField(page)).toContainText(TOOL);
    await expectNoA11yViolations(page);
    await nameField(page).fill(COURSE);
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(shell.main).toContainText('Course saved as a draft.');
    await expect(shell.main).toContainText('Outside tool');
    const courses = new CoursesPage(page);
    await courses.publishDraft();
    await expect(courses.heading('Your course is live')).toBeVisible();
  });

  test('takes the name along from a new course', async ({ page, signInAs }) => {
    await signInAs('admin');
    await new AdminShellPage(page).openShell('/admin/courses/new');
    await nameField(page).fill(COURSE);
    await page.getByRole('button', { name: 'Next: add content' }).click();
    await page.getByRole('link', { name: 'Use an outside tool' }).click();
    await expect(nameField(page)).toHaveValue(COURSE);
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page.getByRole('link', { name: 'Use an outside tool' })).toBeVisible();
  });

  test('fits every screen', async ({ page, signInAs }) => {
    await signInAs('admin');
    await new AdminShellPage(page).openShell('/admin/courses/new/tool');
    await atEverySize(page, async () => {
      await expect(toolField(page)).toBeVisible();
    });
  });
});
