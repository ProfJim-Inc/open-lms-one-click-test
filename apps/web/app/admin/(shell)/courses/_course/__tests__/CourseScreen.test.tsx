import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aCoach,
  aCourse,
  aLearner,
  anOtherCourse,
  anUploadedVideo,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  aVideo,
  COURSE_ID,
} from '../../../../../../test/courses';
import { anItem, moduleId, theModules } from '../../../../../../test/modules';
import { renderInTheme } from '../../../../../../test/render';
import { publishCourseAction, removeLearnerAction } from '../../_actions/actions';
import { PUBLISH_COPY } from '../../_copy/courses';
import { toRow } from '../../_learners/model';
import { abilitiesOf } from '../abilities';
import { CourseScreen, type CourseScreenProps } from '../CourseScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));
vi.mock('../../_actions/actions', () => ({
  publishCourseAction: vi.fn(),
  removeLearnerAction: vi.fn(),
  enrolRoundAction: vi.fn(),
  searchPeopleAction: vi.fn(() => Promise.resolve({ kind: 'people', people: [], next: null })),
}));

const ADMIN = abilitiesOf(['courses.manage', 'enrolments.manage', 'people.read', 'progress.read']);
const AUTHOR = abilitiesOf(['courses.manage']);
const rows = [toRow(aLearner())];
const SHOWN: CourseScreenProps = {
  view: { kind: 'course', course: aCourse() },
  assigned: { kind: 'assigned', rows: [], more: false },
  learners: { kind: 'learners', rows, after: null, next: null },
  abilities: ADMIN,
  mark: null,
};
const show = (changes: Partial<CourseScreenProps> = {}) =>
  renderInTheme(<CourseScreen {...SHOWN} {...changes} />);
const TO_PUBLISH = PUBLISH_COPY.toPublish;
const button = (name: string | RegExp) => screen.queryByRole('button', { name });

beforeEach(() => {
  vi.mocked(publishCourseAction).mockReset();
  vi.mocked(removeLearnerAction).mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
});
afterEach(cleanup);

describe('one course', () => {
  it('says what it is, where it stands and who is enrolled', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Handling price objections');
    const details = within(screen.getByRole('group', { name: 'Course details' }));
    expect(details.getByText('Published')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Curriculum' })).toBeTruthy();
    const table = within(screen.getByRole('table', { name: 'Learners of this course' }));
    expect(table.getByText('Grace Mbeki')).toBeTruthy();
    expect(table.getByText('34% done')).toBeTruthy();
  });

  it('shows an author the course but not who is enrolled', () => {
    show({ assigned: null, learners: null, abilities: AUTHOR });
    expect(button('Unpublish')).toBeTruthy();
    expect(button('Enrol people')).toBeNull();
    expect(screen.queryByText('Assigned to')).toBeNull();
    expect(screen.getByText(/Admins enrol people/)).toBeTruthy();
  });

  it('is said to be missing when it was deleted between the two reads', () => {
    show({ learners: { kind: 'missing' } });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'This course does not exist',
    );
  });

  it('keeps the course and its learners when only the groups and teams cannot be read', () => {
    show({ assigned: { kind: 'problem', problem: { kind: 'error', requestId: 'req-8' } } });
    expect(screen.getByText(/Reference req-8/)).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Learners of this course' })).toBeTruthy();
  });

  it('keeps the course on screen when only its learners cannot be read', () => {
    show({ learners: { kind: 'problem', problem: { kind: 'error', requestId: 'req-7' } } });
    expect(screen.getByRole('group', { name: 'Course details' })).toBeTruthy();
    expect(screen.getByText(/Reference req-7/)).toBeTruthy();
  });

  it('opens the enrol dialog when that is why the page was opened', () => {
    show({ mark: 'enrol' });
    expect(screen.getByRole('dialog', { name: /Enrol people in/ })).toBeTruthy();
  });
});

describe('changing a course from its page', () => {
  it.each([
    ['link', aCourse()],
    ['coach', aCoach()],
    ['roleplay', aRoleplay()],
    ['outside tool', aToolCourse()],
    ['package', aPackageCourse('scorm')],
    ['type it does not know', anOtherCourse()],
  ])('is offered for a %s', (_kind, course) => {
    show({ view: { kind: 'course', course } });
    const change = screen.getByRole('link', { name: 'Edit details' });
    expect(change.getAttribute('href')).toBe(`/admin/courses/${COURSE_ID}/edit`);
  });
});

describe('uploading from a course', () => {
  const uploads = () =>
    screen
      .queryAllByRole('link', { name: /^(Upload|Replace) / })
      .map((link) => [link.textContent, link.getAttribute('href')]);

  it.each([
    [
      'an empty course',
      aCourse({ content: null, published: false }),
      [
        ['Upload a video', `/admin/courses/${COURSE_ID}/video`],
        ['Upload a package', `/admin/courses/${COURSE_ID}/package`],
      ],
    ],
    ['a link', aCourse(), []],
    [
      'a video from its address',
      aVideo(),
      [['Replace the video', `/admin/courses/${COURSE_ID}/video`]],
    ],
    [
      'an uploaded video',
      anUploadedVideo(),
      [['Replace the video', `/admin/courses/${COURSE_ID}/video`]],
    ],
    ['a coach', aCoach(), []],
    ['a type it does not know', anOtherCourse(), []],
    [
      'a package',
      aPackageCourse('cmi5'),
      [['Replace the package', `/admin/courses/${COURSE_ID}/package`]],
    ],
  ])('offers what fits %s', (_name, course, offered) => {
    show({ view: { kind: 'course', course } });
    expect(uploads()).toEqual(offered);
  });

  it('lets a course with a package be published', () => {
    show({ view: { kind: 'course', course: aPackageCourse('scorm', { published: false }) } });
    expect(button(TO_PUBLISH)).toBeTruthy();
  });
});

describe('publishing', () => {
  const draft = { kind: 'course', course: aCourse({ published: false }) } as const;

  it('is done in the last step, which shows the course first', () => {
    show({ view: draft });
    expect(button(/^Publish/)).toBeNull();
    fireEvent.click(button(TO_PUBLISH) as HTMLElement);
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}/publish`);
    expect(publishCourseAction).not.toHaveBeenCalled();
  });

  it('is not offered for a video without its length, or a course with nothing in it', () => {
    const video = aVideo({ published: false });
    const content = { ...video.content, durationSeconds: null } as typeof video.content;
    show({ view: { kind: 'course', course: { ...video, content } } });
    expect(button(TO_PUBLISH)).toBeNull();
    expect(screen.getByRole('link', { name: 'Add the length' })).toBeTruthy();
    cleanup();
    show({ view: { kind: 'course', course: aCourse({ published: false, content: null }) } });
    expect(button(TO_PUBLISH)).toBeNull();
    expect(screen.getByRole('link', { name: 'Add a link or video' })).toBeTruthy();
  });

  it('says at the top who does not see the draft, with the way to publish it', () => {
    show({ view: draft, counts: { learners: 2, completed: 0 } });
    expect(screen.getByText('Not visible to 2 learners.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Publish' }).getAttribute('href')).toBe(
      `/admin/courses/${COURSE_ID}/publish`,
    );
  });

  it('says it together with what is missing, and offers no publishing until that is there', () => {
    const empty = aCourse({ published: false, content: null });
    show({ view: { kind: 'course', course: empty }, counts: { learners: 3, completed: 1 } });
    const said = screen.getByText('Not visible to 2 of 3 learners.');
    expect(said.parentElement?.textContent).toContain('This course has nothing to open yet.');
    expect(screen.queryByRole('link', { name: 'Publish' })).toBeNull();
  });

  it('says nothing of the kind for a draft nobody has, or a published course', () => {
    show({ view: draft, counts: { learners: 0, completed: 0 } });
    expect(screen.queryByText(/Not visible/)).toBeNull();
    cleanup();
    show({ counts: { learners: 2, completed: 0 } });
    expect(screen.queryByText(/Not visible/)).toBeNull();
  });

  it('asks before it unpublishes', async () => {
    vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'done', state: 'ready' });
    show();
    fireEvent.click(button('Unpublish') as HTMLElement);
    expect(publishCourseAction).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole('alertdialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(screen.getByText(/^Unpublished\. /)).toBeTruthy());
    expect(publishCourseAction).toHaveBeenCalledWith(COURSE_ID, false);
  });
});

describe('the link for learners', () => {
  const link = `${window.location.origin}/courses/${COURSE_ID}`;
  const copyWith = (writeText: () => Promise<void>) => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    show();
    fireEvent.click(button('Copy link') as HTMLElement);
  };
  afterEach(() => vi.unstubAllGlobals());

  it('is copied from the page of a published course', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    copyWith(writeText);
    await waitFor(() => expect(button('Link copied')).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(link);
  });

  it('is said where the browser does not copy it', async () => {
    copyWith(() => Promise.reject(new Error('not allowed')));
    await waitFor(() => expect(screen.getByText(new RegExp(`${link}$`))).toBeTruthy());
    expect(button('Copy link')).toBeTruthy();
  });

  it('is not there for a draft, which learners cannot open', () => {
    show({ view: { kind: 'course', course: aCourse({ published: false }) } });
    expect(button('Copy link')).toBeNull();
  });
});

describe('removing a learner', () => {
  it('asks first, then says what was kept', async () => {
    vi.mocked(removeLearnerAction).mockResolvedValue({ kind: 'done' });
    show();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove: Grace Mbeki' })[0] as HTMLElement,
    );
    expect(removeLearnerAction).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => expect(screen.getByText(/Grace Mbeki was removed/)).toBeTruthy());
    expect(router.refresh).toHaveBeenCalled();
  });

  it('says so when an enrolment rule keeps them enrolled', async () => {
    vi.mocked(removeLearnerAction).mockResolvedValue({ kind: 'kept' });
    show();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove: Grace Mbeki' })[0] as HTMLElement,
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => expect(screen.getByText(/Grace Mbeki is still enrolled/)).toBeTruthy());
    expect(screen.queryByText(/was removed/)).toBeNull();
  });
});

describe('a course made of modules', () => {
  const divided = aCourse({
    content: null,
    published: false,
    moduleCounts: { modules: 2, items: 2 },
  });
  const content = { kind: 'modules', modules: theModules() } as const;
  const edit = `/admin/courses/${COURSE_ID}/content`;
  const showDivided = (changes: Partial<CourseScreenProps> = {}) =>
    show({ view: { kind: 'course', course: divided }, content, ...changes });
  const linkTo = (name: string) => screen.queryByRole('link', { name })?.getAttribute('href');

  it('shows each module with its items, and leads to where they are changed', () => {
    showDivided();
    const curriculum = within(screen.getByRole('region', { name: 'Curriculum' }));
    expect(curriculum.getAllByRole('heading').map((one) => one.textContent)).toEqual([
      'Module 1The basics',
      'Module 2Practice',
    ]);
    expect(curriculum.getByText('A short read.')).toBeTruthy();
    expect(curriculum.getByText('Nothing in this module yet.')).toBeTruthy();
    expect(linkTo('Edit content')).toBe(edit);
    expect(screen.queryByRole('link', { name: /package/ })).toBeNull();
    expect(button(TO_PUBLISH)).toBeTruthy();
  });

  it('can be published only once each video has its length', () => {
    const video = {
      kind: 'video',
      url: 'https://media.example.org/a.mp4',
      file: null,
      durationSeconds: null,
      completionPercent: 90,
    } as const;
    const items = [anItem(1, 'A clip', { content: video })];
    const modules = theModules({ modules: [{ id: moduleId(1), title: 'One', items }] });
    showDivided({ content: { kind: 'modules', modules } });
    expect(button(TO_PUBLISH)).toBeNull();
    expect(linkTo('Add the length')).toBe(edit);
  });

  it('says so when its modules cannot be read, and not that it is empty', () => {
    showDivided({ content: { kind: 'problem', problem: { kind: 'error', requestId: 'req-9' } } });
    expect(screen.queryByText('Nothing in this course yet.')).toBeNull();
    expect(screen.getByText('req-9')).toBeTruthy();
    const details = within(screen.getByRole('group', { name: 'Course details' }));
    expect(details.getByText('Items').nextSibling?.textContent).toBe('2');
    expect(linkTo('Edit content')).toBeUndefined();
  });

  it('leads an empty course to its content, for everything that can go in', () => {
    const empty = aCourse({ content: null, published: false });
    const modules = theModules({ revision: 0, modules: [] });
    showDivided({
      view: { kind: 'course', course: empty },
      content: { kind: 'modules', modules },
    });
    expect(linkTo('Add content')).toBe(edit);
    expect(linkTo('Upload a video')).toBe(`/admin/courses/${COURSE_ID}/video`);
    expect(linkTo('Upload a package')).toBeUndefined();
  });

  it('has no video to upload once it is divided, also with nothing in its modules', () => {
    const divided = aCourse({
      content: null,
      published: false,
      moduleCounts: { modules: 1, items: 0 },
    });
    const modules = theModules({ modules: [{ id: moduleId(1), title: 'One', items: [] }] });
    showDivided({
      view: { kind: 'course', course: divided },
      content: { kind: 'modules', modules },
    });
    expect(linkTo('Add content')).toBe(edit);
    expect(linkTo('Upload a video')).toBeUndefined();
  });

  it('offers no change of modules for a course from before that people have started', () => {
    showDivided({
      view: { kind: 'course', course: aCourse() },
      content: { kind: 'modules', modules: theModules({ canChange: false }) },
    });
    expect(linkTo('Edit content')).toBeUndefined();
    expect(linkTo('Edit details')).toBe(`/admin/courses/${COURSE_ID}/edit`);
  });
});
