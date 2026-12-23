import { expect, test } from '../../fixtures/test';
import { expectNoA11yViolations } from '../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../helpers/layout';
import { noMockApi } from '../../helpers/mock-api';
import { RoutePage } from '../../pages/route-page';
import { APP_ROUTES } from '../../pages/routes';

const HTTP_OK = 200;
const SMOKE = { tag: '@smoke' };

for (const route of APP_ROUTES) {
  test(
    `${route.name} (${route.path}) loads cleanly, accessibly and without overflow`,
    SMOKE,
    async ({ page, signInAs }) => {
      test.skip(noMockApi && route.persona !== undefined, 'needs the mock API');
      const routePage = new RoutePage(page, route);
      if (route.persona) {
        await signInAs(route.persona);
      }

      await test.step('responds with HTTP 200', async () => {
        const response = await routePage.open();
        expect(response?.status()).toBe(HTTP_OK);
      });
      await test.step('shows its main heading', async () => {
        await expect(routePage.mainHeading).toBeVisible();
      });
      await test.step('has no axe WCAG 2.2 AA violations', () => expectNoA11yViolations(page));
      await test.step('does not scroll sideways', () => expectNoHorizontalOverflow(page));
    },
  );
}
