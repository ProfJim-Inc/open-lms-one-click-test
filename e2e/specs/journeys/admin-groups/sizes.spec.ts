import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { GROUP_FIXTURES } from '../../../mock-api/groups-data';
import { GroupsPage } from '../../../pages/groups-page';

const TURNED = { width: 844, height: 390 };

/** Runs `check` at every size, on the page as it stands. */
async function atEverySize(page: Page, check: () => Promise<void>): Promise<void> {
  for (const { name, width, height } of [...EDGE_SIZES, ...SIZES]) {
    await test.step(`${name}, ${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await check();
      await expectSound(page);
    });
  }
}

/** On screen without scrolling the page: what a dialog's buttons must always be. */
async function expectReachable(target: Locator, touch: boolean): Promise<void> {
  await expect(target).toBeInViewport({ ratio: 1 });
  if (touch) {
    await expectTouchTarget(target, 'the button');
  }
}

test.describe('the groups screens at every size', () => {
  test.slow();

  test('the list: its main action, the search and the groups', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openList();
    await atEverySize(page, async () => {
      await expectReachable(groups.newButton, isMobile);
      await expect(groups.search).toBeVisible();
      await expect(groups.groups.first()).toBeVisible();
    });
  });

  test('one group: its people and what can be done to it', async ({ page, signInAs, isMobile }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.byHand);
    await atEverySize(page, async () => {
      await expect(groups.members).toHaveCount(3);
      if (isMobile) {
        await expectTouchTarget(groups.button('Add to group'), 'add to group');
        await expectTouchTarget(groups.button('Remove Grace Mbeki'), 'remove');
        // In the table the whole cell is the target, not the box of the link itself.
        if (await groups.memberResults.getByRole('list', { name: 'Members' }).isVisible()) {
          await expectTouchTarget(groups.member('Grace Mbeki'), 'a member');
        }
      }
    });
  });

  test('the longest name a group can have', async ({ page, signInAs }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openList('?q=donau');
    await atEverySize(page, () => expect(groups.groups).toHaveCount(1));
    await groups.openGroup(GROUP_FIXTURES.longName);
    await atEverySize(page, () => expect(groups.members).toHaveCount(1));
  });

  test('making a group: the buttons stay on screen and a turn keeps what was typed', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openList();
    await groups.newButton.click();
    await groups.newField('Description').fill('Half typed');
    await atEverySize(page, async () => {
      await expect(groups.newField('Description')).toHaveValue('Half typed');
      await expectReachable(groups.makeButton, isMobile);
    });
    await page.setViewportSize(TURNED);
    await groups.makeButton.click();
    await expect(groups.newField('Name')).toBeFocused();
    await expect(groups.newField('Name')).toBeInViewport({ ratio: 1 });
  });

  test('deleting: the question and both answers stay on screen', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const groups = new GroupsPage(page);
    await signInAs('it-admin');
    await groups.openGroup(GROUP_FIXTURES.byHand);
    await groups.button('Delete group').click();
    await atEverySize(page, async () => {
      await expectReachable(groups.dialogButton('Cancel'), isMobile);
      await expectReachable(groups.dialogButton('Delete group'), isMobile);
    });
  });
});
