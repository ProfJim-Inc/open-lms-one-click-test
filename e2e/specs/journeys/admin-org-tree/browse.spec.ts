import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { orgTreeRequests } from '../../../helpers/org-tree-api';
import { UNITS } from '../../../mock-api/org-tree-data';
import { OrgTreePage } from '../../../pages/org-tree-page';

const TOP = 7;
const FIRST_PAGE = 25;
const REGIONS = 40;

test.skip(noMockApi, 'signing in needs the mock API');

test('an IT admin opens the tree piece by piece, and one unit in it', async ({
  page,
  request,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  const token = await signInAs('it-admin');
  await org.open();

  await test.step('only the top of 3,000 units is loaded', async () => {
    await expect(org.rows).toHaveCount(TOP);
    await expect(org.row('Engineering')).toHaveAttribute('aria-expanded', 'false');
    expect(await orgTreeRequests(request, token)).toEqual(['GET /org-units?limit=25']);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });

  await test.step('a long group comes a page at a time', async () => {
    await org.toggle('Operations').click();
    await expect(org.rows).toHaveCount(TOP + FIRST_PAGE + 1);
    await org.otherRow('Show more units').click();
    await expect(org.rows).toHaveCount(TOP + REGIONS);
    await expect(org.row('Region 26')).toBeFocused();
  });

  await test.step('closing it and opening it again asks for nothing', async () => {
    const before = await orgTreeRequests(request, token);
    await org.toggle('Operations').click();
    await expect(org.rows).toHaveCount(TOP);
    await org.toggle('Operations').click();
    await expect(org.rows).toHaveCount(TOP + REGIONS);
    await org.toggle('Operations').click();
    expect(await orgTreeRequests(request, token)).toEqual(before);
  });

  await test.step('choosing a unit shows its people and managers, and is in the address', async () => {
    await org.row('Engineering').click();
    await expect(page).toHaveURL(new RegExp(`unit=${UNITS.engineering}$`));
    await expect(org.card('Engineering')).toBeVisible();
    await expect(org.people).toHaveCount(3);
    await expect(org.managers).toHaveText([/Tomas Varga/]);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });

  await test.step('the people of the units below are listed when asked', async () => {
    await org.main.getByRole('switch', { name: 'Include units below' }).click();
    await expect(org.people).toHaveCount(22);
  });

  await test.step('Back returns to the tree as it was left', async () => {
    if (isMobile) {
      await expect(org.tree).toBeHidden();
      await org.back.click();
      await expect(org.row('Engineering')).toBeFocused();
    } else {
      await page.goBack();
    }
    await expect(org.main.getByText('Choose a division or team')).toBeVisible({
      visible: !isMobile,
    });
    await expect(org.rows).toHaveCount(TOP);
  });
});

test('a link to a unit deep in the tree opens everything above it', async ({ page, signInAs }) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open(UNITS.reliability);
  await expect(org.card('Site reliability')).toContainText('Engineering / Platform');
  await expect(org.chosen).toHaveAttribute('aria-level', '3');
});

test('search finds a unit anywhere and says where it sits', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await org.open();
  await org.search.fill('region 07, site 7');
  await expect(org.results.getByRole('listitem')).toHaveCount(5);
  await expect(org.result('Region 07, site 71')).toContainText('Operations / Region 07');
  await expectNoA11yViolations(page);
  await org.result('Region 07, site 71').click();
  await expect(org.card('Region 07, site 71')).toBeVisible();
  if (isMobile) {
    await org.back.click();
  }
  await expect(org.row('Region 07, site 71')).toBeFocused();
  await expect(org.search).toHaveValue('');

  await org.search.fill('zeppelin');
  await expect(org.main.getByText('Nothing found')).toBeVisible();
  await org.search.fill('');
  await expect(org.row('Region 07, site 71')).toBeVisible();
  await expect(org.search).toBeFocused();
});
