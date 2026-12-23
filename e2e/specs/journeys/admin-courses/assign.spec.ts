import { expect, test } from '../../../fixtures/test';
import { controlCourses, courseRequests } from '../../../helpers/courses-api';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { COURSES } from '../../../mock-api/courses-data';
import { CoursesPage } from '../../../pages/courses-page';

const OPEN = { name: 'Assign', exact: true } as const;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin assigns a course to a group and a team, then takes it from the group', async ({
  page,
  signInAs,
  request,
  isMobile,
}) => {
  const courses = new CoursesPage(page);
  const token = await signInAs('admin');
  const saved = async (): Promise<number> =>
    (await courseRequests(request, token)).filter((line) => /^POST .*-rules$/.test(line)).length;
  await courses.openCourse(COURSES.link);
  await expect(courses.assigned.getByText('No group or team has this course yet.')).toBeVisible();

  await test.step('the popup says how many people get it before anything is saved', async () => {
    await courses.assigned.getByRole('button', OPEN).click();
    await courses.chooseAudience('Book club');
    // Grace is one of the three, and is enrolled already.
    await expect(
      courses.dialog.getByText('2 people will get this course. 1 more has it already.'),
    ).toBeVisible();
    await expectSound(page);
    expect(await saved()).toBe(0);
    await courses.dialogButton('Assign').click();
    await expect(courses.assigned.getByText('Book club now has this course.')).toBeVisible();
    await expect(courses.dialog).toHaveCount(0);
    expect(await saved()).toBe(1);
    await expect(courses.learners.getByText('Farid Haddad')).toBeVisible();
  });

  await test.step('a team counts with or without the teams below it', async () => {
    await courses.assigned.getByRole('button', OPEN).click();
    await courses.chooseAudience('Sales');
    await expect(courses.dialog.getByText('23 people will get this course.')).toBeVisible();
    await courses.dialog.getByRole('checkbox', { name: 'Include the teams below it' }).uncheck();
    await expect(courses.dialog.getByText(/^Nobody is in it yet/)).toBeVisible();
    await courses.dialog.getByRole('checkbox', { name: 'Include the teams below it' }).check();
    await expect(courses.dialog.getByText('23 people will get this course.')).toBeVisible();
    await courses.dialogButton('Assign').click();
    await expect(courses.assigned.getByText('Team, with the teams below it')).toBeVisible();
    await expectSound(page);
  });

  await test.step('it is taken from the group only after a question', async () => {
    const remove = courses.assigned.getByRole('button', { name: 'Remove: Book club' });
    if (isMobile) {
      await expectTouchTarget(remove, 'remove a group');
    }
    await remove.click();
    await expectSound(page);
    await courses.confirm('Remove').click();
    await expect(courses.assigned.getByText('Book club no longer has this course.')).toBeVisible();
    await expect(remove).toHaveCount(0);
    await expect(courses.assigned.getByRole('listitem')).toHaveCount(1);
  });

  await test.step('a refusal is said in the popup, which stays open', async () => {
    await courses.assigned.getByRole('button', OPEN).click();
    await courses.chooseAudience('Empty group');
    await expect(courses.dialog.getByText(/^Nobody is in it yet/)).toBeVisible();
    await controlCourses(request, token, { op: 'fail', mode: 'forbidden' });
    await courses.dialogButton('Assign').click();
    await expect(courses.dialog.getByText(/You can no longer do this/)).toBeVisible();
    await expectSound(page);
  });
});
