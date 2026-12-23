import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { PeoplePage } from '../../../pages/people-page';

const NAMES = {
  severalTeams: 'Farid Haddad',
  noTeam: 'Grace Mbeki',
  invited: 'Ben Carter',
  leftLongAgo: 'Elena Petrova',
  longest: /^Wolfe/,
};

/** The text of a person's row that can be seen, in the order it is read. */
const seen = (row: Locator): Promise<string> =>
  row.evaluate((element) => (element as HTMLElement).innerText.replace(/\s+/g, ' '));

test.describe('what the list says about each person', () => {
  test('their teams, courses done and last active, at every size', async ({ page, signInAs }) => {
    test.slow();
    const people = new PeoplePage(page);
    await signInAs('it-admin');

    await test.step('several teams are counted, not all listed', async () => {
      await people.openList('?q=farid.haddad');
      await atEverySize(page, async () => {
        const row = people.row(NAMES.severalTeams);
        const text = await seen(row);
        expect(text).toContain('Creator');
        expect(text).toContain('Facilities, Finance, Sales and 2 more');
        expect(text).toContain('12 of 12');
        expect(text).toMatch(/Yesterday/);
      });
    });

    await test.step('ordinary emails are there in full, from a tablet up', async () => {
      await people.openList('?q=haddad');
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const emails = people.results.getByText(/@example\.org$/).filter({ visible: true });
        await expect(emails.nth(5)).toBeVisible();
        const cut = await emails.evaluateAll((lines) =>
          lines
            .filter(
              (line) =>
                line.scrollWidth > line.clientWidth + 1 ||
                line.scrollHeight > line.clientHeight + 1,
            )
            .map((line) => line.textContent),
        );
        expect(cut, `cut at ${width}`).toEqual([]);
      }
    });

    await test.step('no team', async () => {
      await people.openList('?q=grace');
      await atEverySize(page, async () => {
        const text = await seen(people.row(NAMES.noTeam));
        expect(text).toContain('5 of 6');
        expect(text).toMatch(/Today/);
        expect(text).not.toContain('Sales');
      });
    });

    await test.step('the longest name and team there can be, who never started', async () => {
      await people.openList('?q=wolfe');
      await atEverySize(page, async () => {
        const row = people.row(NAMES.longest);
        await expect(row.getByText('Not started').filter({ visible: true })).toBeVisible();
        await expect(row.getByText('0 of 4').filter({ visible: true })).toBeVisible();
        const name = await row.getByText(NAMES.longest).filter({ visible: true }).boundingBox();
        expect(name?.width, 'the name is not squeezed by the team').toBeGreaterThan(90);
      });
    });
  });

  test('a person who cannot learn now shows why', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList('?q=ben.carter');
    expect(await seen(people.row(NAMES.invited))).toMatch(/added/i);
    await people.openList('?q=elena.petrova');
    expect(await seen(people.row(NAMES.leftLongAgo))).toMatch(/deactivated/i);
    await expectNoA11yViolations(page);
  });

  test('a manager over one team sees the teams they manage, and how far people are', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('unit-manager');
    await people.openList();
    const mine = people.row(/Amara|Bilal|Chidi/).first();
    expect(await seen(mine)).toMatch(/Engineering|Platform|Site reliability|Web/);
    await expect(people.results.getByText(/^\d+ of \d+/).filter({ visible: true })).not.toHaveCount(
      0,
    );
    await expectNoA11yViolations(page);
  });
});
