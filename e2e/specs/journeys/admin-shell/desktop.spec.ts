import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { meCalls, noMockApi } from '../../../helpers/mock-api';
import { AdminShellPage, HOME_HEADING } from '../../../pages/admin-shell-page';

const MENU = ['Home', 'People', 'Teams', 'Courses', 'Analytics', 'Roles', 'Brand', 'Settings'];
const MAX_TABS = 12;
const HOME_COURSES = 4;

test.describe('the admin shell on a desktop', () => {
  test.skip(noMockApi, 'signs in through the mock API');
  test.skip(({ isMobile }) => isMobile, 'the phone layout has its own journey');

  test('an IT admin moves through the menu by keyboard', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.openShell();
    await expect(shell.heading(HOME_HEADING)).toBeVisible();
    await expect(page).toHaveTitle('Home · Open LMS admin');

    await test.step('the first Tab stop is the skip link, and it leads to the content', async () => {
      await page.keyboard.press('Tab');
      await expect(shell.skipLink).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(shell.main).toBeFocused();
    });

    await test.step('Tab walks the menu in its order', async () => {
      await shell.openShell();
      for (let presses = 0; presses < MAX_TABS; presses += 1) {
        await page.keyboard.press('Tab');
        if (await shell.menuLink('Home').evaluate((link) => link === document.activeElement)) {
          break;
        }
      }
      await expect(shell.menuLink('Home')).toBeFocused();
      for (const label of MENU.slice(1)) {
        await page.keyboard.press('Tab');
        await expect(shell.menuLink(label)).toBeFocused();
      }
    });

    await test.step('Enter opens the focused page and focus moves to its content', async () => {
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(shell.menuLink('Roles')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/admin\/roles$/);
      await expect(shell.heading('Who can do what')).toBeVisible();
      await expect(shell.main).toBeFocused();
      await expect(page).toHaveTitle('Roles · Open LMS admin');
      await expect(shell.menuLink('Roles')).toHaveAttribute('aria-current', 'page');
      await expect(shell.menu.locator('[aria-current="page"]')).toHaveCount(1);
    });
  });

  test('Home says how many learn a course and how far they are, to who may know', async ({
    page,
    signInAs,
  }) => {
    const shell = new AdminShellPage(page);
    const course = shell.section('Your courses').getByRole('link', { name: /^Data privacy/ });
    await signInAs('admin');
    await shell.openShell();
    await expect(course).toContainText(/\d+\slearners • \d+%\sdone/);
    await expect(shell.section('Your courses')).toContainText('No learners yet');

    await signInAs('author');
    await shell.openShell();
    await expect(course).toContainText('Published');
    await expect(shell.section('Your courses')).not.toContainText('learner');
  });

  test('Home greets the person and says plainly what is not there yet', async ({
    page,
    signInAs,
  }) => {
    const shell = new AdminShellPage(page);
    await signInAs('admin');
    await shell.openShell();
    await expect(shell.heading(HOME_HEADING)).toBeVisible();
    await expect(shell.section('Your courses').getByRole('listitem')).toHaveCount(HOME_COURSES);
    await expect(shell.section('Recent activity')).toContainText(
      'Priya Shah gave Daniel Okafor the Manager role',
    );
    await expect(shell.section('Recent activity').getByRole('listitem').first()).toContainText(
      '12 min ago',
    );
    await expect(shell.section('Recent activity').getByRole('listitem')).toHaveCount(5);

    await test.step('the logo is a picture that loads, not a broken one', async () => {
      const width = await shell.logoImage.evaluate((image: HTMLImageElement) => image.naturalWidth);
      expect(width).toBeGreaterThan(0);
    });

    await test.step('"New course" and "Audit log" lead to real pages', async () => {
      await shell.main.getByRole('button', { name: 'New course' }).click();
      await expect(shell.heading('Name your course')).toBeVisible();
      await shell.menuLink('Home').click();
      await shell.main.getByRole('link', { name: 'Audit log' }).click();
      await expect(shell.heading('Every change, newest first')).toBeVisible();
    });
  });

  test('Settings holds its pages as tabs, only those the person may open', async ({
    page,
    signInAs,
  }) => {
    const shell = new AdminShellPage(page);
    const tabs = shell.settingsTabs.getByRole('tab');

    await test.step('an IT admin can move between all settings tabs', async () => {
      await signInAs('it-admin');
      await shell.openShell();
      await shell.menuLink('Settings').click();
      await expect(shell.heading(/added, all read-only$/)).toBeVisible();
      expect(await tabs.allInnerTexts()).toEqual([
        'Connectors',
        'MCP',
        'Outside tools',
        'Sign-in',
        'AI provider',
        'AI coach',
        'Audit log',
      ]);
      await tabs.filter({ hasText: 'Audit log' }).click();
      await expect(shell.heading('Every change, newest first')).toBeVisible();
      await expect(shell.settingsTabs.getByRole('tab', { selected: true })).toHaveText('Audit log');
      await expect(shell.menuLink('Settings')).toHaveAttribute('aria-current', 'page');
      await expectNoA11yViolations(page);
    });

    await test.step('an admin does not have the ones that set up the platform', async () => {
      await signInAs('admin');
      await shell.open('/admin/settings/connectors');
      await expect(shell.heading(/added, all read-only$/)).toBeVisible();
      expect(await tabs.allInnerTexts()).toEqual([
        'Connectors',
        'Sign-in',
        'AI coach',
        'Audit log',
      ]);
      await shell.open('/admin/settings/mcp');
      await expect(shell.heading('You do not have access to this page')).toBeVisible();
    });
  });

  test('a manager sees only the sections a manager can open', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('manager');
    await shell.open();
    await expect(shell.heading(HOME_HEADING)).toBeVisible();
    expect(await shell.menuLabels()).toEqual(['Home', 'People', 'Teams', 'Analytics']);
    await expect(shell.section('Recent activity')).toHaveCount(0);
    await expect(shell.section('Your courses')).toHaveCount(0);
    const results = shell.section('How learning is going');
    await expect(results.getByRole('listitem')).toHaveCount(HOME_COURSES);
    await results.getByRole('link', { name: /^Data privacy/ }).click();
    await expect(shell.heading('Data privacy')).toBeVisible();
  });

  test('the account menu shows the person and their roles', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.openShell();
    await shell.accountButton('Asha Rao').click();
    const menu = page.getByRole('menu');
    await expect(page.getByText('asha.rao@example.org')).toBeVisible();
    await expect(menu).toContainText('Roles: IT admin, Creator');
    await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
    await expectNoA11yViolations(page);
    await menu.getByRole('menuitem', { name: 'My learning' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  });

  test('each page load asks the API who is signed in exactly once', async ({
    page,
    request,
    signInAs,
  }) => {
    const shell = new AdminShellPage(page);
    const token = await signInAs('it-admin');
    await shell.open();
    await expect(shell.heading(HOME_HEADING)).toBeVisible();
    expect(await meCalls(request, token)).toBe(1);

    await shell.menuLink('People').click();
    await expect(shell.heading('Your people')).toBeVisible();
    expect(await meCalls(request, token)).toBe(2);
  });
});
