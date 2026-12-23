import { expect, test } from '../../fixtures/test';
import { expectNoHorizontalOverflow } from '../../helpers/layout';
import { noMockApi } from '../../helpers/mock-api';
import { EDGE_SIZES, SIZES } from '../../helpers/sizes';
import { expectTouchTarget } from '../../helpers/targets';
import { AdminShellPage, HOME_HEADING } from '../../pages/admin-shell-page';

const PLACES = 8;
// A list that scrolls stops on a whole pixel, which can leave a fraction of one hidden.
const WHOLE = 0.98;

test('the admin shell fits every size', { tag: '@smoke' }, async ({ page, signInAs, isMobile }) => {
  test.skip(noMockApi, 'signs in through the mock API');
  const shell = new AdminShellPage(page);
  await signInAs('admin');
  await shell.openShell();

  for (const { name, width, height, shell: kind } of [...SIZES, ...EDGE_SIZES]) {
    await test.step(`${name}, ${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await expect(shell.layout(kind)).toBeVisible();
      await expect(shell.heading(HOME_HEADING)).toBeVisible();
      await expectNoHorizontalOverflow(page);
      const main = shell.main.getByRole('button', { name: 'New course' });
      await expect(main, 'the main action is on the first screen').toBeInViewport({ ratio: WHOLE });

      if (kind === 'phone') {
        await shell.openMenuButton.click();
        await expect(shell.drawer).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
      await expect(shell.menu.getByRole('link')).toHaveCount(PLACES);
      if (kind === 'rail') {
        // The rail closes up on a low window, so it never has to scroll at these sizes.
        await expect(shell.menuLink('Settings'), 'no scrolling').toBeInViewport({ ratio: WHOLE });
        await expect(shell.railArrow('down'), 'nothing is hidden below').toHaveCount(0);
        await expect(shell.railArrow('up'), 'nothing is hidden above').toHaveCount(0);
      }
      const last = shell.menuLink('Settings');
      // From the first place: focusing a link that already has focus scrolls nothing.
      await shell.menuLink('Home').focus();
      await last.focus();
      await expect(last, 'the last place can be reached').toBeInViewport({ ratio: WHOLE });
      await expect(shell.accountButton('Priya Shah')).toBeVisible();
      if (isMobile) {
        await expectTouchTarget(last, `menu link at ${name}`);
        await expectTouchTarget(main, `main action at ${name}`);
      }
      if (kind === 'phone') {
        await page.keyboard.press('Escape');
        await expect(shell.drawer).toHaveCount(0);
      }
    });
  }
});
