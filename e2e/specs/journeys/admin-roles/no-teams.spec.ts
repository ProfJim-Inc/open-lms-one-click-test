import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { controlOrgTree } from '../../../helpers/org-tree-api';
import { expectTouchTarget } from '../../../helpers/targets';

// All of it, give or take a rounded pixel.
const FULLY = 0.99;

test.describe('the roles screen before any team exists', () => {
  test('says there are no teams yet and leads to Teams', async ({
    page,
    request,
    signInAs,
    isMobile,
  }) => {
    test.slow();
    const token = await signInAs('it-admin');
    await controlOrgTree(request, token, { op: 'clear' });
    await page.goto('/admin/roles');
    const units = page.getByRole('main').getByRole('region', { name: 'Managers over a unit' });
    const toTeams = units.getByRole('link', { name: 'Go to Teams' });

    await expect(units.getByText(/There are no teams or divisions yet\./)).toBeVisible();
    await expect(units.getByRole('button', { name: /^Choose a unit/ })).toHaveCount(0);
    await atEverySize(page, async () => {
      await toTeams.scrollIntoViewIfNeeded();
      await expect(toTeams).toBeInViewport({ ratio: FULLY });
    });
    if (isMobile) {
      await expectTouchTarget(toTeams, 'the link to Teams');
    }

    await toTeams.click();
    await expect(page).toHaveURL(/\/admin\/organisation$/);
    await expect(page.getByRole('main').getByText('No divisions or teams yet')).toBeVisible();
  });
});
