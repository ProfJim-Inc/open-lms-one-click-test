import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { COURSES } from '../../../mock-api/courses-data';
import { DIVIDED } from '../../../mock-api/modules-data';
import { CoursesPage } from '../../../pages/courses-page';

const LONG = 240_000;
/** Less than this breaks a name of three short words over as many lines. */
const ROOM_FOR_A_NAME = 150;

test.skip(noMockApi, 'signs in through the mock API');

test('an item of a course has room for its name at every size, and says its kind once', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(LONG);
  const courses = new CoursesPage(page);
  await signInAs('author');
  await courses.openCourse(COURSES.divided);
  const item = courses.main
    .getByRole('region', { name: 'Curriculum' })
    .getByRole('listitem')
    .filter({ hasText: DIVIDED.lab });
  const text = item.getByText(DIVIDED.lab, { exact: true }).locator('..');
  await atEverySize(page, async () => {
    await expect(item.getByText('SCORM package').filter({ visible: true })).toHaveCount(1);
    const box = await text.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(ROOM_FOR_A_NAME);
  });
});
