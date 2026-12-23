import { expect, test, type Page } from '@playwright/test';
import { AdminShellPage, HOME_HEADING } from '../pages/admin-shell-page';
import { CoursesPage } from '../pages/courses-page';
import { PeoplePage } from '../pages/people-page';
import { readAnalytics } from './parts/analytics';
import * as B from './parts/brand';
import * as C from './parts/courses';
import { keepAdmin } from './parts/kept';
import { askForCode, createFirstAdmin } from './parts/keycloak';
import * as L from './parts/lessons';
import * as K from './parts/packages';
import * as Lib from './parts/library';
import * as P from './parts/people';
import { bothSizes, picture } from './parts/pictures';
import * as R from './parts/roles';
import * as S from './parts/setup';

const VIDEO = 'Product tour, new';
const BY_CREATOR = 'Greeting a guest';
const FULL_MENU = ['Home', 'People', 'Teams', 'Courses', 'Analytics', 'Roles', 'Brand', 'Settings'];

// One story on one install: each part starts where the last one ended.
test.describe.configure({ mode: 'serial' });

let admin: Page;
let learner: Page;
let creator: Page;
let manager: Page;
let second: Page;

test.beforeAll(async ({ browser }) => {
  admin = await P.browserFor(browser, P.FIRST_ADMIN);
  learner = await P.browserFor(browser, P.LEARNER);
  creator = await P.browserFor(browser, P.CREATOR);
  manager = await P.browserFor(browser, P.MANAGER);
  second = await P.browserFor(browser, P.ADMIN);
});

test('the first admin comes in with a temporary password and a one-time code', async () => {
  const password = createFirstAdmin();
  await admin.goto('/admin');
  await admin.getByRole('button', { name: 'Continue' }).click();
  await P.fillSignIn(admin, P.FIRST_ADMIN, password);
  const secret = await P.answerFirstSteps(admin, P.FIRST_ADMIN, (step) =>
    bothSizes(admin, `first-admin-${step}`),
  );
  // Setting up the code is not enough: the admin area sends them for a new one.
  await P.enterCode(admin, secret);
  await S.expectSetupOpen(admin);
  await keepAdmin(admin, secret);
});

test('the first admin puts setup off, and can work without it', async () => {
  const shell = new AdminShellPage(admin);
  await S.putSetupOff(admin);
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
  await expect.poll(() => shell.menuLabels()).toEqual(FULL_MENU);
  await bothSizes(admin, 'admin-home');
});

test('the admin publishes a page as a course and enrols a learner', async () => {
  const courses = new CoursesPage(admin);
  await courses.open();
  await bothSizes(admin, 'no-courses-yet');
  await C.fillPageCourse(admin, C.READING);
  await bothSizes(admin, 'preview');
  await courses.button('Publish course').click();
  await expect(courses.heading('Your course is live')).toBeVisible();
  await picture(admin, 'course-is-live');
  await R.addPerson(admin, P.LEARNER);
  await C.enrol(admin, C.READING, P.LEARNER);
  await bothSizes(admin, 'learner-enrolled');
});

test('on a phone, the admin saves a video course as a draft, changes it and publishes it', async () => {
  const courses = new CoursesPage(admin);
  await admin.setViewportSize(P.PHONE);
  await courses.startCourse('Product tour');
  await courses.startItem();
  await courses.dialog.getByRole('radio', { name: 'A video' }).check();
  await courses.dialogField('Address').fill(`${C.SITE}/tour.webm`);
  await courses.dialogField('Minutes').fill('0');
  await courses.dialogField('Seconds').fill('20');
  await courses.dialogField('Done when they have watched').fill('50');
  await picture(admin, 'add-video-phone');
  await courses.dialogButton('Add').click();
  await courses.dialogButton('Done').click();
  await C.toPreview(admin);
  await courses.button(/^Save/).click();
  await expect(courses.main.getByText(/Course saved as a draft/)).toBeVisible();
  await picture(admin, 'draft-phone');
  await courses.link(/^(Change|Edit details)$/).click();
  await courses.field('Course name').fill(VIDEO);
  await courses.button('Save changes').click();
  await expect(courses.heading(VIDEO)).toBeVisible();
  await courses.publishDraft();
  await expect(courses.heading('Your course is live')).toBeVisible();
  await admin.setViewportSize(P.DESKTOP);
  await C.enrol(admin, VIDEO, P.LEARNER);
});

test('the learner reads the page and says it is finished', async () => {
  await P.signIn(learner, P.LEARNER, '/courses');
  await expect(L.courseOn(learner, VIDEO)).toBeVisible();
  await bothSizes(learner, 'my-courses');
  await L.openFromMyCourses(learner, C.READING);
  await L.readPage(learner);
  await bothSizes(learner, 'page-finished');
});

test('the learner watches the video until it counts', async () => {
  await L.openFromMyCourses(learner, VIDEO);
  await learner.getByRole('button', { name: 'Start the video' }).click();
  const video = learner.locator('video');
  await expect(video).toBeVisible();
  await video.evaluate((v: HTMLVideoElement) => (v.paused ? v.play() : undefined));
  await expect(learner.getByText('Course completed')).toBeVisible({ timeout: 60_000 });
  await bothSizes(learner, 'video-finished');
  await learner.goto('/courses');
  await learner.getByRole('button', { name: 'Finished' }).click();
  await expect(L.courseOn(learner, VIDEO)).toBeVisible();
});

test("the learner's own pages add up what the server recorded", async () => {
  await learner.goto('/analytics');
  const figure = (label: string) => learner.locator(`dt:text-is("${label}") + dd`);
  await expect(figure('Finished')).toHaveText('2');
  await expect(figure('In progress')).toHaveText('0');
  await bothSizes(learner, 'my-analytics');
  await learner.goto('/');
  await expect(learner.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await bothSizes(learner, 'my-home');
});

test('the admin sees both courses as completed', async () => {
  await C.expectCompleted(admin, C.READING, P.LEARNER);
  await C.expectCompleted(admin, VIDEO, P.LEARNER);
});

for (const [title, standard, kind] of [
  [L.SCORM, 'scorm', 'SCORM package'],
  [L.CMI5, 'cmi5', 'cmi5 package'],
] as const) {
  test(`the admin uploads a ${kind}, publishes it and enrols the learner`, async () => {
    await K.uploadPackage(admin, title, standard);
    await bothSizes(admin, `${standard}-uploaded`);
    await K.publishUploaded(admin, title, kind);
    await C.enrol(admin, title, P.LEARNER);
  });

  test(`the learner leaves the ${kind} half way, comes back to the same page and finishes`, async () => {
    await L.readHalf(learner, title, standard);
    await learner.getByRole('button', { name: 'Close the course' }).click();
    await expect(learner.locator('iframe')).toHaveCount(0);
    await L.carryOnAndFinish(learner, title);
    await bothSizes(learner, `${standard}-finished`);
    await C.expectCompleted(admin, title, P.LEARNER);
    await bothSizes(admin, `${standard}-seen-by-admin`);
  });
}

test('the admin gives a creator, a manager and an admin their roles', async () => {
  const people = new PeoplePage(admin);
  await R.addPerson(admin, P.CREATOR);
  await R.giveRole(admin, P.CREATOR, 'Creator');
  await bothSizes(admin, 'creator-role-given');
  await R.addPerson(admin, P.MANAGER);
  await R.giveRoleOnRolesPage(admin, P.MANAGER);
  await bothSizes(admin, 'manager-role-given');
  await R.addPerson(admin, P.ADMIN);
  await R.giveRole(admin, P.ADMIN, 'Admin');
  await picture(admin, 'admin-role-given');
  await people.openList();
  await expect(people.people).toHaveCount(5);
  await bothSizes(admin, 'people');
});

test('a creator makes and publishes a course, and cannot enrol anyone', async () => {
  const shell = new AdminShellPage(creator);
  const courses = new CoursesPage(creator);
  await P.signIn(creator, P.CREATOR, '/admin');
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
  await expect.poll(() => shell.menuLabels()).toEqual(['Home', 'Courses']);
  await bothSizes(creator, 'creator-home');
  await C.fillPageCourse(creator, BY_CREATOR);
  await courses.button('Publish course').click();
  await expect(courses.heading('Your course is live')).toBeVisible();
  await expect(courses.button('Assign people')).toHaveCount(0);
  await bothSizes(creator, 'creator-course-is-live');
  await courses.button('Open the course page').click();
  await expect(courses.heading(BY_CREATOR)).toBeVisible();
  await expect(courses.main.getByText(/^Your role manages courses/)).toBeVisible();
  await expect(courses.button('Enrol people')).toHaveCount(0);
  await bothSizes(creator, 'creator-course');
  // The address that opens the enrol dialog for an admin.
  await courses.open(`${new URL(creator.url()).pathname}?enrol=1`);
  await expect(courses.heading(BY_CREATOR)).toBeVisible();
  await expect(courses.dialog).toHaveCount(0);
  await R.expectRefused(creator, ['/admin/people', '/admin/analytics', '/admin/roles']);
  await R.expectRefused(creator, ['/admin/settings/sign-in', '/admin/settings/audit-log']);
  await picture(creator, 'creator-refused');
});

test('a creator fills the library and makes a course from it, and the learner finishes it', async () => {
  await Lib.fillLibrary(creator);
  await Lib.courseFromLibrary(creator);
  await C.enrol(admin, Lib.FROM_LIBRARY, P.LEARNER);
  await Lib.finishFromLibrary(learner);
  await C.expectCompleted(admin, Lib.FROM_LIBRARY, P.LEARNER);
});

test('a manager reads how people are doing, and can change nothing', async () => {
  const shell = new AdminShellPage(manager);
  const courses = new CoursesPage(manager);
  const people = new PeoplePage(manager);
  await P.signIn(manager, P.MANAGER, '/admin');
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
  await expect.poll(() => shell.menuLabels()).toEqual(['Home', 'People', 'Teams', 'Analytics']);
  await bothSizes(manager, 'manager-home');
  await readAnalytics(manager, C.READING);
  await courses.course(C.READING).first().click();
  await expect(courses.learners.getByText(P.nameOf(P.LEARNER))).toBeVisible();
  await expect(courses.learners).toContainText('Completed');
  await expect(courses.main.getByRole('button', { name: /Enrol|Remove/ })).toHaveCount(0);
  await bothSizes(manager, 'manager-progress');
  await people.openList();
  await expect(people.person(P.nameOf(P.LEARNER))).toBeVisible();
  await expect(people.inviteButton).toHaveCount(0);
  await people.person(P.nameOf(P.LEARNER)).click();
  await expect(people.main.getByText('You can see people, but not change them.')).toBeVisible();
  await expect(people.main.getByRole('switch')).toHaveCount(0);
  await expect(people.main.getByRole('button', { name: /Edit|Deactivate/ })).toHaveCount(0);
  await bothSizes(manager, 'manager-person');
  await R.expectRefused(manager, ['/admin/courses', '/admin/courses/new', '/admin/roles']);
  await R.expectRefused(manager, ['/admin/people/new', '/admin/settings/audit-log']);
});

test('a learner gets no admin pages', async () => {
  for (const path of ['/admin', '/admin/courses/new', '/admin/people', '/admin/roles']) {
    await learner.goto(path);
    await expect(R.noAdminAccess(learner), path).toBeVisible();
    await expect(learner.getByRole('navigation', { name: 'Admin' })).toHaveCount(0);
  }
  await bothSizes(learner, 'learner-no-admin');
});

test('the admin gives the LMS its own colors, logo and room, and the learner sees them', async () => {
  await test.step('only someone who runs the organisation may change them', async () => {
    await R.expectRefused(creator, ['/admin/brand']);
    await R.expectRefused(manager, ['/admin/brand']);
    await learner.goto('/admin/brand');
    await expect(R.noAdminAccess(learner)).toBeVisible();
    await picture(learner, 'learner-cannot-open-brand');
  });
  await test.step('until then everyone has the standard look', async () => {
    await learner.goto('/');
    await B.expectStandardLook(learner);
  });
  await test.step('the admin changes all three and publishes', async () => {
    await B.changeEverything(admin);
    await B.expectChangeKept(admin);
    await new AdminShellPage(admin).openShell('/admin');
    await bothSizes(admin, 'brand-admin-home');
  });
  await test.step('the learner sees them on Home, on My courses and on a course page', async () => {
    await learner.goto('/');
    await B.expectOwnLook(learner);
    await bothSizes(learner, 'brand-learner-home');
    await learner.goto('/courses');
    await B.expectOwnLook(learner);
    await bothSizes(learner, 'brand-learner-courses');
    await B.openFinishedCourse(learner, C.READING);
    await B.expectOwnLook(learner);
    await bothSizes(learner, 'brand-learner-course');
  });
});

test('the admin goes back to the standard look, and so does the learner', async () => {
  await B.goBackToStandard(admin);
  await learner.goto('/');
  await B.expectStandardLook(learner);
  await B.openFinishedCourse(learner, C.READING);
  await B.expectStandardLook(learner);
  await bothSizes(learner, 'brand-learner-standard-again');
});

test('an invited admin gets in only with a one-time code', async () => {
  const shell = new AdminShellPage(second);
  await test.step('a password alone opens nothing', async () => {
    await P.signIn(second, P.ADMIN, '/admin');
    await expect(R.adminHeldBack(second)).toBeVisible();
    await bothSizes(second, 'invited-admin-password-only');
  });
  await test.step('Keycloak asks them to set up a code, and then for a new one', async () => {
    await askForCode(P.ADMIN);
    await P.signOutAndIn(second, P.ADMIN);
    await expect(second.locator('input[name=totp]')).toBeVisible();
    await bothSizes(second, 'invited-admin-sets-up-code');
    const secret = await P.setUpCode(second);
    await expect(R.adminHeldBack(second)).toBeVisible();
    await P.signOutAndIn(second, P.ADMIN);
    await P.enterCode(second, secret);
    await expect(shell.heading(HOME_HEADING)).toBeVisible();
    await bothSizes(second, 'invited-admin-home');
  });
  await test.step('they run everything but the platform and the IT admin', async () => {
    await expect.poll(() => shell.menuLabels()).toEqual(FULL_MENU);
    await S.expectNoNotice(second);
    await R.expectRefused(second, ['/admin/setup']);
    await R.expectRefused(second, ['/admin/settings/mcp']);
    const people = new PeoplePage(second);
    await people.openList();
    await people.person(P.nameOf(P.FIRST_ADMIN)).click();
    await expect(people.main.getByText(/^This person has permissions you do not/)).toBeVisible();
    await expect(people.main.getByRole('switch')).toHaveCount(0);
    await C.enrol(second, BY_CREATOR, P.LEARNER);
  });
});

test('a removed role stops working at once, also on a page that is already open', async () => {
  const courses = new CoursesPage(creator);
  await C.fillPageCourse(creator, 'Too late');
  await R.removeCreator(admin, P.CREATOR);
  await courses.button('Publish course').click();
  await expect(creator.getByText(/^You can no longer add courses/)).toBeVisible();
  await bothSizes(creator, 'removed-role-open-page');
  await creator.goto('/admin/courses');
  await expect(R.noAdminAccess(creator)).toBeVisible();
  await creator.goto('/courses');
  await expect(creator.getByRole('heading', { level: 1, name: 'My courses' })).toBeVisible();
  const all = new CoursesPage(admin);
  await all.open();
  await expect(all.course(BY_CREATOR).first()).toBeVisible();
  await expect(all.course('Too late')).toHaveCount(0);
  await bothSizes(admin, 'all-courses');
});

test('the first admin is called by the name they signed in with', async () => {
  await new AdminShellPage(admin).openShell('/admin');
  const greeting = admin.getByRole('heading', { level: 1 });
  await expect(greeting).toHaveText(new RegExp(`^Good \\w+, ${P.FIRST_ADMIN.first}$`));
});

test('the first admin finishes setup later, and finds the answers again', async () => {
  await S.finishSetup(admin);
  await S.expectSetupKept(admin);
});

test('the admin enrols the people who learn in other browsers', async () => {
  for (const { who } of P.OTHER_BROWSERS) {
    await R.addPerson(admin, who);
    await C.enrol(admin, L.SCORM, who);
    await C.enrol(admin, L.CMI5, who);
  }
});

test('nothing broke on the way', () => {
  expect(P.problems).toEqual([]);
});
