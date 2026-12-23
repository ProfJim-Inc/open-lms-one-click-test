import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { expectDrawnAtTouchSize, expectTouchTarget } from '../../../helpers/targets';
import { UNITS } from '../../../mock-api/org-tree-data';

const HEADING = 'Who can do what';
const SMALL_PHONE = { width: 360, height: 800 };
const DESKTOP = { width: 1366, height: 768 };
const SMALL_BUTTON = 32;
// A place in the list of holders, so the page has a way back and the pager is drawn.
const SECOND_PAGE = Buffer.from(
  JSON.stringify(['b', '00000000-0000-4000-8000-000000000000']),
).toString('base64url');

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/admin/roles${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}

test.describe('the roles screen at every size', () => {
  test('one form of the table, and the controls that give and remove a role', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page, `?role=author&unit=${UNITS.operations}`);
    const main = page.getByRole('main');
    const controls = [
      main.getByRole('button', { name: /^Give the Creator role/ }),
      main.getByRole('button', { name: /^Remove the Creator role/ }).first(),
      main.getByRole('button', { name: /^Make someone a manager/ }),
    ];
    await atEverySize(page, async () => {
      const forms = main
        .getByRole('table', { name: HEADING })
        .or(main.getByRole('list', { name: HEADING }))
        .filter({ visible: true });
      await expect(forms).toHaveCount(1);
      const hidden = await forms.evaluate((form) => {
        let most = 0;
        for (let box = form.parentElement; box; box = box.parentElement) {
          most = Math.max(most, box.scrollWidth - box.clientWidth);
        }
        return most;
      });
      expect(hidden, 'what the table hides to its side').toBeLessThanOrEqual(1);
      for (const control of controls) {
        await control.scrollIntoViewIfNeeded();
        await expect(control).toBeInViewport({ ratio: 1 });
        if (isMobile) {
          await expectTouchTarget(control, 'a control of the roles page');
        }
      }
    });
  });

  test('giving a role: the question and both answers stay on screen', async ({
    page,
    signInAs,
  }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page, '?role=author');
    await page
      .getByRole('main')
      .getByRole('button', { name: /^Give the Creator role/ })
      .click();
    await page.getByRole('combobox', { name: 'Find a person' }).fill('mbeki');
    await page.getByRole('option', { name: /Grace Mbeki/ }).click();
    const dialog = page.getByRole('alertdialog');
    await atEverySize(page, async () => {
      for (const name of ['Cancel', 'Give role']) {
        await expect(dialog.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
      }
    });
  });

  test('a page as narrow as a phone draws Remove and the pager at touch size', async ({
    page,
    signInAs,
  }) => {
    await signInAs('it-admin');
    await page.setViewportSize(SMALL_PHONE);
    await open(page, `?role=author&after=${SECOND_PAGE}&unit=${UNITS.operations}`);
    const main = page.getByRole('main');
    const controls = [
      main.getByRole('button', { name: /^Remove the Creator role/ }).first(),
      main.getByRole('button', { name: /^Remove .* as a manager of Operations$/ }),
      main.getByRole('button', { name: 'First page', exact: true }),
      main.getByRole('button', { name: 'Next', exact: true }),
    ];
    for (const control of controls) {
      await expect(control).toHaveCount(1);
      await expectDrawnAtTouchSize(control, 'a control of the roles page');
    }
  });

  test('a wide page keeps Remove small, and draws each control once', async ({
    page,
    signInAs,
  }) => {
    await signInAs('it-admin');
    await page.setViewportSize(DESKTOP);
    await open(page, `?role=author&after=${SECOND_PAGE}&unit=${UNITS.operations}`);
    const main = page.getByRole('main');
    const remove = main.getByRole('button', { name: /^Remove .* as a manager of Operations$/ });
    await expect(remove).toHaveCount(1);
    expect((await remove.boundingBox())?.height).toBe(SMALL_BUTTON);
    await expect(main.getByRole('button', { name: 'First page', exact: true })).toHaveCount(1);
  });
});
