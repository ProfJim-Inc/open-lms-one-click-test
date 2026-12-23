import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { controlCourses } from '../../../helpers/courses-api';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { UNITS } from '../../../mock-api/org-tree-data';
import { BROKEN_REQUEST_ID } from '../../../mock-api/personas';
import { CoursesPage, REPORT_PATH } from '../../../pages/courses-page';

const PAGE_SIZE = 8;
// The divisions and teams at the top of the mock organisation.
const TOP_TEAMS = 7;
// The filter opens with every team, and typing before that list is in cancels it. Only the list
// with an empty search: a search that fails, or an error answer, still fails the test.
const FIRST_TEAMS_LEFT = /^request failed: \S+\/admin\/analytics\/teams\?q= \(net::ERR_ABORTED\)$/;

test.skip(noMockApi, 'signs in through the mock API');

const figure = (page: Page, label: string) =>
  page.getByRole('region', { name: 'Learning in numbers' }).locator('dl > div', {
    has: page.getByText(label, { exact: true }),
  });

test('an admin reads the figures for a period and opens the learners of a course', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.slow();
  const courses = new CoursesPage(page);
  await signInAs('admin');
  await courses.open(REPORT_PATH);
  await expect(figure(page, 'Enrolled')).toContainText('on the 30 days before');
  await expect(courses.cards).toHaveCount(PAGE_SIZE);

  await test.step('it fits every size', () =>
    atEverySize(page, async () => {
      await expect(figure(page, 'Active learners')).toBeVisible();
    }));

  await test.step('another period changes the figures and the address', async () => {
    const quarter = courses.main.getByRole('tab', { name: '90 days' });
    if (isMobile) {
      await expectTouchTarget(quarter, 'a period');
    }
    await quarter.click();
    await expect(page).toHaveURL(/\?days=90$/);
    await expect(figure(page, 'Enrolled')).toContainText('on the 90 days before');
    await expect(figure(page, 'Active learners')).toContainText('last 30 days');
  });

  await test.step('Next and a search keep the period', async () => {
    await courses.button('Next').click();
    await expect(page).toHaveURL(/days=90&after=/);
    await courses.search.fill('privacy');
    await expect(courses.cards).toHaveCount(1);
    await expect(page).toHaveURL(/\?days=90&q=privacy$/);
  });

  await test.step('a course opens its learners', async () => {
    await courses.course('Data privacy').click();
    await expect(courses.heading('Data privacy')).toBeVisible();
    await expect(courses.main.getByText('50 learners on this page')).toBeVisible();
  });
});

test('an admin narrows the page to one team and takes its numbers along', async ({
  pageExpecting,
  signInAs,
  isMobile,
}) => {
  test.slow();
  const page = await pageExpecting([FIRST_TEAMS_LEFT]);
  const courses = new CoursesPage(page);
  await signInAs('admin');
  await courses.open(REPORT_PATH);
  const teams = courses.main.getByRole('list', { name: 'Teams' });
  await expect(teams.getByRole('listitem')).toHaveCount(TOP_TEAMS);

  await test.step('a team opens with the teams under it', async () => {
    await teams.getByRole('link', { name: 'Sales' }).click();
    await expect(page).toHaveURL(/\?team=/);
    await expect(courses.main.getByText('How learning is going in Sales.')).toBeVisible();
    await expect(teams.getByRole('link', { name: 'Enterprise' })).toBeVisible();
    await expectSound(page);
  });

  await test.step('the filter finds any other team by name', async () => {
    const filter = courses.main.getByRole('button', { name: /^Team/ });
    if (isMobile) {
      await expectTouchTarget(filter, 'the team filter');
    }
    await filter.click();
    await page.getByPlaceholder('Search teams').fill('reliability');
    await page.getByRole('option', { name: /Site reliability/ }).click();
    await expect(
      courses.main.getByText('How learning is going in Site reliability.'),
    ).toBeVisible();
    await expect(teams).toHaveCount(0);
  });

  await test.step('Export saves the same team and period as a file', async () => {
    const saved = page.waitForEvent('download');
    await courses.button('Export').click();
    const file = await saved;
    expect(file.suggestedFilename()).toMatch(/^learning-30-days-\d{4}-\d\d-\d\d\.csv$/);
    const text = await readFile(await file.path(), 'utf8');
    expect(text).toContain('"Last 30 days","Site reliability",');
    expect(text).toContain('"Now, by course",');
  });
});

test('a manager of one team sees the figures of that team, and no course list', async ({
  page,
  signInAs,
}) => {
  const courses = new CoursesPage(page);
  await signInAs('unit-manager');
  await courses.open(REPORT_PATH);
  await expect(courses.main.getByText(/in the teams you manage/)).toBeVisible();
  await expect(figure(page, 'Completion rate')).toContainText('enrolments');
  await expect(courses.main.getByRole('list', { name: 'Teams' })).toContainText('Engineering');
  await expect(courses.main.getByText('Completion by course')).toHaveCount(0);

  const saved = page.waitForEvent('download');
  await courses.button('Export').click();
  const text = await readFile(await (await saved).path(), 'utf8');
  expect(text).toContain('"Your teams"');
  expect(text).not.toContain('Sales');
  expect(text).not.toContain('by course');

  // A team that is not theirs, named in the address, gives nothing away.
  await courses.open(`${REPORT_PATH}?team=${UNITS.sales}`);
  await expect(courses.main.getByText(/That team is gone, or you cannot see it/)).toBeVisible();
  await expect(courses.main.getByText('Sales')).toHaveCount(0);
  await expectSound(page);
});

test('what goes wrong is said once, with a way on', async ({ page, signInAs, request }) => {
  const courses = new CoursesPage(page);
  const token = await signInAs('admin');
  await controlCourses(request, token, { op: 'fail', mode: 'broken' });
  await courses.open(REPORT_PATH);
  await expect(courses.main.getByText('Something went wrong')).toHaveCount(1);
  await expect(courses.main.getByText(BROKEN_REQUEST_ID)).toBeVisible();
  await expectSound(page);

  await controlCourses(request, token, { op: 'fail', mode: 'forbidden' });
  await courses.button('Try again').click();
  await expect(courses.main.getByText('You can no longer see learning numbers')).toBeVisible();

  await controlCourses(request, token, { op: 'fail', mode: null });
  await courses.button('Try again').click();
  await expect(figure(page, 'Enrolled')).toBeVisible();
});
