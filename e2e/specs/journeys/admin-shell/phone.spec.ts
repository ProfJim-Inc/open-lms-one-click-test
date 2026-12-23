import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { AdminShellPage, HOME_HEADING } from '../../../pages/admin-shell-page';

const NARROWEST = { width: 320, height: 640 };

test.describe('the admin shell on a phone', () => {
  test.skip(noMockApi, 'signs in through the mock API');
  test.skip(({ isMobile }) => !isMobile, 'the desktop layout has its own journey');

  test('an IT admin opens and closes the navigation', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.openShell();
    await expect(shell.heading(HOME_HEADING)).toBeVisible();

    await test.step('the menu starts closed, behind one button', async () => {
      await expect(shell.drawer).toHaveCount(0);
      await expect(shell.openMenuButton).toHaveAttribute('aria-expanded', 'false');
    });

    await test.step('the button opens it, with focus on the current page', async () => {
      await shell.openMenuButton.tap();
      await expect(shell.drawer).toBeVisible();
      await expect(shell.menuLink('Home')).toBeFocused();
      await expect(shell.menu.getByRole('link')).toHaveCount(8);
      await expectNoA11yViolations(page);
    });

    await test.step('Escape closes it and returns focus to the button', async () => {
      await page.keyboard.press('Escape');
      await expect(shell.drawer).toHaveCount(0);
      await expect(shell.openMenuButton).toBeFocused();
    });

    await test.step('the keyboard opens it too, and Tab stays inside', async () => {
      await page.keyboard.press('Enter');
      await expect(shell.drawer).toBeVisible();
      for (let presses = 0; presses < 12; presses += 1) {
        await page.keyboard.press('Tab');
        expect(await shell.drawer.evaluate((panel) => panel.contains(document.activeElement))).toBe(
          true,
        );
      }
    });

    await test.step('its own close button closes it', async () => {
      await shell.closeMenuButton.tap();
      await expect(shell.drawer).toHaveCount(0);
    });

    await test.step('choosing a page closes it and shows the page', async () => {
      await shell.openMenuButton.tap();
      await shell.menuLink('People').tap();
      await expect(page).toHaveURL(/\/admin\/people$/);
      await expect(shell.drawer).toHaveCount(0);
      await expect(shell.heading('Your people')).toBeInViewport();
    });
  });

  test('the logo in the open menu goes to Home and closes the menu', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.openShell('/admin/people');

    await test.step('from another page', async () => {
      await shell.openMenuButton.tap();
      await expect(shell.drawer).toBeVisible();
      await shell.drawerLogo.tap();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(shell.heading(HOME_HEADING)).toBeVisible();
      await expect(shell.drawer).toHaveCount(0);
      await expect(shell.openMenuButton).toHaveAttribute('aria-expanded', 'false');
    });

    await test.step('focus is no longer held inside a menu', async () => {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => document.activeElement?.closest('[role="dialog"]')),
      ).toBeNull();
    });

    await test.step('from Home itself', async () => {
      await shell.openMenuButton.tap();
      await expect(shell.drawer).toBeVisible();
      await shell.drawerLogo.tap();
      await expect(shell.drawer).toHaveCount(0);
      await expect(shell.heading(HOME_HEADING)).toBeVisible();
    });
  });

  test('the bar does not cover the page', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.open('/admin/people');
    const bar = await page.getByRole('banner').boundingBox();
    const heading = await shell.heading('Your people').boundingBox();
    expect(heading?.y ?? 0).toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0));
  });

  test('every control is big enough for a thumb', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await signInAs('it-admin');
    await shell.openShell();
    await expectTouchTarget(shell.openMenuButton, 'open menu button');
    await expectTouchTarget(shell.accountButton('Asha Rao'), 'account button');
    await expectTouchTarget(shell.main.getByRole('link', { name: 'See all' }), 'see all link');
    await expectTouchTarget(
      shell.main.getByRole('button', { name: 'New course' }),
      'new course button',
    );

    await shell.openMenuButton.tap();
    await expectTouchTarget(shell.closeMenuButton, 'close menu button');
    for (const link of await shell.menu.getByRole('link').all()) {
      await expectTouchTarget(link, `menu link ${await link.innerText()}`);
    }

    await shell.open('/admin/settings/connectors');
    for (const tab of await shell.settingsTabs.getByRole('tab').all()) {
      await expectTouchTarget(tab, `settings tab ${await tab.innerText()}`);
    }
  });

  test('nothing scrolls sideways on the narrowest phone', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    await page.setViewportSize(NARROWEST);
    await signInAs('it-admin');
    for (const path of ['/admin', '/admin/people', '/admin/settings/connectors']) {
      await shell.open(path);
      await expect(shell.main.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
    await shell.openMenuButton.tap();
    await expect(shell.drawer).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('the first paint is already the phone layout', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    const withHint = await page.request.get('/admin', { headers: { 'sec-ch-ua-mobile': '?1' } });
    expect(await withHint.text()).toContain('data-layout="phone"');
  });

  test('the first paint is the phone layout for a phone that sends no hint', async ({
    playwright,
    baseURL,
  }) => {
    const iphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const api = await playwright.request.newContext({
      baseURL,
      userAgent: iphone,
      extraHTTPHeaders: { cookie: 'lms_access_token=it-admin' },
    });
    const response = await api.get('/admin');
    expect(await response.text()).toContain('data-layout="phone"');
    await api.dispose();
  });
});
