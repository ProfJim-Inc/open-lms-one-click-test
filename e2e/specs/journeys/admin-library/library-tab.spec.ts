import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { controlLibrary } from '../../../helpers/library-api';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { COURSES } from '../../../mock-api/courses-data';
import { DIVIDED as D } from '../../../mock-api/modules-data';
import { ModulesPage } from '../../../pages/modules-page';

const PRICING = 'Our pricing page';
const POLICY = 'Travel policy';
const PAGE = 20;
const TWO_PAGES = 40;
// The videos and links of the mock library: a course cannot take a coach or a roleplay from here.
const FOR_A_COURSE = 10;

const search = (dialog: Locator) => dialog.getByRole('searchbox', { name: 'Search the library' });

test.skip(noMockApi, 'signs in through the mock API');

test('a long library comes a page at a time', async ({ page, request, signInAs }) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const { dialog } = courses;
  const items = dialog.getByRole('listitem');
  const token = await signInAs('author');
  await controlLibrary(request, token, { op: 'fill', count: TWO_PAGES });
  await modules.open(COURSES.divided);
  await modules.addItemTo(D.practice).click();
  await expect(items).toHaveCount(PAGE);
  await expect(courses.dialogButton('Cancel')).toBeInViewport();
  await courses.dialogButton('Show more').click();
  await expect(items).toHaveCount(TWO_PAGES);
  await courses.dialogButton('Show more').click();
  await expect(items).toHaveCount(TWO_PAGES + FOR_A_COURSE);
  await expect(courses.dialogButton('Show more')).toHaveCount(0);
  await expect(dialog.getByRole('list', { name: 'Library items' })).toBeFocused();
  await expectSound(page);

  await search(dialog).fill('no such thing');
  await expect(dialog.getByText(/^Nothing found\./)).toBeVisible();
  await search(dialog).fill('Handout 40');
  await expect(items).toHaveCount(1);
  await courses.dialogButton('Add Handout 40').click();
  await courses.dialogButton('Done').click();
  await expect(modules.itemMenu('Handout 40')).toBeVisible();
});

test('a library that failed comes back on another try, and an empty one says so', async ({
  page,
  request,
  signInAs,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const { dialog } = courses;
  const token = await signInAs('author');
  await controlLibrary(request, token, { op: 'fail', on: true });
  await modules.open(COURSES.divided);
  await modules.addItemTo(D.practice).click();
  await expect(dialog.getByRole('alert')).toContainText('could not be loaded');
  await controlLibrary(request, token, { op: 'fail', on: false });
  await courses.dialogButton('Try again').click();
  await expect(dialog.getByRole('listitem')).toHaveCount(FOR_A_COURSE);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await courses.dialogButton('Cancel').click();

  await controlLibrary(request, token, { op: 'empty' });
  await modules.addItemTo(D.practice).click();
  await expect(dialog.getByText(/^Nothing in the library yet\./)).toBeVisible();
  await expectSound(page);
});

test('of several items, only the one archived meanwhile is named', async ({
  page,
  request,
  signInAs,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const token = await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.addFromLibrary(PRICING, D.practice);
  await modules.addFromLibrary(POLICY, D.practice);
  await controlLibrary(request, token, { op: 'archive', title: POLICY });
  await modules.next.click();
  const alert = courses.main.getByRole('alert');
  await expect(alert).toContainText(`“${POLICY}” is no longer in the library`);
  await expect(alert).not.toContainText(PRICING);
  await modules.choose(modules.itemMenu(POLICY), 'Remove');
  await modules.next.click();
  await expect(courses.heading('Preview and publish')).toBeVisible();
  await expect(courses.main.getByText(PRICING)).toBeVisible();
});
