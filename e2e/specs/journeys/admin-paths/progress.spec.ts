import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { failPaths } from '../../../helpers/paths-api';
import { expectSound } from '../../../helpers/sound';
import { PATHS } from '../../../mock-api/learning-paths-data';
import { REPORT_PATH } from '../../../pages/courses-page';
import { PathsPage, PATH_REPORTS_PATH } from '../../../pages/paths-page';

const LATE = 3;
const EVERY_SIZE = 180_000;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin sees who is late on a path', async ({ page, signInAs }) => {
  const paths = new PathsPage(page);
  await signInAs('admin');
  await paths.openPath(PATHS.sales);
  await expect(paths.learners.getByText('Amara Brandt')).toBeVisible();
  await paths.showLate(LATE);
  await expect(paths.learners.getByText('Amara Brandt')).toHaveCount(0);
  await expectSound(page);
});

test('an author changes a path but not who has it', async ({ page, signInAs }) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  await signInAs('author');
  await paths.openPath(PATHS.sales);
  await expect(courses.heading('Selling with confidence')).toBeVisible();
  await expect(courses.assigned).toHaveCount(0);
  await expect(paths.learners).toHaveCount(0);

  await paths.choose('Data privacy', 'Move up');
  await expect(courses.main.getByText(/only someone who may enroll them/)).toBeVisible();
  await expectSound(page);
  await paths.pathAction('Delete path');
  await courses.confirm('Delete').click();
  await expect(courses.main.getByText(/Ask an admin to take it from them first/)).toBeVisible();

  await paths.openPath(PATHS.leading);
  await paths.choose('Data privacy', 'Move up');
  await expect(courses.main.getByText('Data privacy is now 2 of 3.')).toBeAttached();
});

test('a manager reads how people are doing in Analytics', async ({ page, signInAs, request }) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  const token = await signInAs('manager');
  await courses.open(REPORT_PATH);
  await paths.tab.click();
  await expect(courses.heading('Learning paths')).toBeVisible();
  await expect(courses.button('New path')).toHaveCount(0);
  await expectSound(page);
  await courses.link('Selling with confidence').click();
  await expect(courses.heading('Selling with confidence')).toBeVisible();
  await expect(courses.main.getByText('26 people, 5 completed, 3 overdue.')).toBeVisible();
  await paths.showLate(LATE);
  await expectSound(page);

  await failPaths(request, token, 'forbidden');
  await paths.open(PATH_REPORTS_PATH);
  await expect(paths.cards).toHaveCount(0);
  await expectSound(page);
});

test('the report of a path fits every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(EVERY_SIZE);
  const paths = new PathsPage(page);
  await signInAs('manager');
  await paths.open(PATH_REPORTS_PATH);
  await atEverySize(page, () => expect(paths.cards.first()).toBeVisible());
  await paths.open(`${PATH_REPORTS_PATH}/${PATHS.sales}`);
  await atEverySize(page, () => expect(paths.learners).toBeVisible());
});
