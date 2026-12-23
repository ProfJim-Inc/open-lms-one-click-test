import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID, linkCourse, myCourse } from '../../../../../test/learning';
import { signedInAs } from '../../../../../test/me';
import { resetRequest } from '../../../../../test/next-headers';
import { resetNavigation } from '../../../../../test/next-navigation';
import { ITEMS, only, outline } from '../../../../../test/outline';
import { renderInTheme } from '../../../../../test/render';
import type { ApiFailure } from '../../../../_api/call';
import { launchCourse, readMyCourse, readMyOutline } from '../../../../_api/learning';
import { loadMe } from '../../../../_api/me';
import CoursePage, { generateMetadata } from '../(course)/page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../../test/next-headers')).headersMock);
vi.mock('../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../_api/learning', () => ({
  readMyCourse: vi.fn(),
  readMyOutline: vi.fn(),
  launchCourse: vi.fn(),
}));

const props = (courseId = COURSE_ID, query: Record<string, string> = {}) => ({
  params: Promise.resolve({ courseId }),
  searchParams: Promise.resolve(query),
});
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const fail = (failure: Partial<ApiFailure>) =>
  vi.mocked(readMyCourse).mockResolvedValue({
    ok: false,
    failure: { code: 'internal', status: 500, requestId: null, ...failure },
  });
const open = async (...args: Parameters<typeof props>) =>
  renderInTheme(await CoursePage(props(...args)));

beforeEach(() => {
  resetNavigation(`/courses/${COURSE_ID}`);
  resetRequest();
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  vi.mocked(launchCourse).mockReset();
  vi.mocked(readMyOutline).mockReset();
  vi.mocked(readMyCourse).mockReset().mockResolvedValue({ ok: true, data: myCourse() });
});
afterEach(cleanup);

describe('the course page', () => {
  it('is headed by the course title', async () => {
    await open();
    expect(heading()).toBe('Fire safety at work');
  });

  it('reads the course by the id in the address', async () => {
    await open();
    expect(readMyCourse).toHaveBeenCalledWith(COURSE_ID);
  });

  it('launches nothing while it is drawn: a visit alone starts and completes nothing', async () => {
    vi.mocked(readMyCourse).mockResolvedValue({ ok: true, data: linkCourse('on_open') });
    await open();
    expect(launchCourse).not.toHaveBeenCalled();
  });

  it('reads no course before it knows who is signed in', async () => {
    vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
    await open();
    expect(heading()).toBe('You are signed out');
    expect(readMyCourse).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<ApiFailure>, string]>([
    ['there is no such course', { code: 'not_found', status: 404 }, 'This course does not exist'],
    [
      'the learner is not enrolled',
      { code: 'not_enrolled', status: 403 },
      'You are not enrolled in this course',
    ],
    [
      'the course is offline',
      { code: 'course_not_published', status: 409 },
      'This course is not available right now',
    ],
    ['the sign-in ended', { code: 'unauthenticated', status: 401 }, 'You are signed out'],
    [
      'the account was turned off',
      { code: 'deactivated', status: 403 },
      'Your account is turned off',
    ],
    [
      'the person is not on the list',
      { code: 'not_registered', status: 403 },
      'You are not on the list yet',
    ],
    [
      'the email is not confirmed',
      { code: 'email_not_verified', status: 403 },
      'Confirm your email address first',
    ],
    [
      'the sign-in server is down',
      { code: 'auth_unavailable', status: 503 },
      'The sign-in server is not answering',
    ],
    [
      'the API cannot be reached',
      { code: 'unreachable', status: 0 },
      'We could not reach the server',
    ],
    [
      'the API refuses for another reason',
      { code: 'forbidden', status: 403 },
      'Something went wrong',
    ],
    ['the API fails', { code: 'internal', status: 500 }, 'Something went wrong'],
    ['the answer makes no sense', { code: 'unexpected', status: 200 }, 'Something went wrong'],
  ])('says why when %s', async (_name, failure, title) => {
    fail(failure);
    await open();
    expect(heading()).toBe(title);
  });

  it('offers the way back to My courses from a course that cannot be shown', async () => {
    fail({ code: 'not_enrolled', status: 403 });
    await open();
    expect(screen.getByRole('link', { name: /Back to My courses/ }).getAttribute('href')).toBe(
      '/courses',
    );
  });

  it('says the page did not open when the new tab was sent back here', async () => {
    vi.mocked(readMyCourse).mockResolvedValue({ ok: true, data: linkCourse('on_open') });
    await open(COURSE_ID, { open: 'failed' });
    expect(screen.getByText(/The page could not be opened/)).toBeTruthy();
  });
});

describe('a course made of modules', () => {
  const holds = (data: ReturnType<typeof outline>) => {
    const course = {
      ...myCourse().course,
      title: data.title,
      description: 'About selling.',
      kind: null,
      durationSeconds: null,
      completion: null,
    };
    const itemCounts = {
      total: data.modules.flatMap(({ items }) => items).length,
      completed: 0,
    };
    vi.mocked(readMyCourse).mockResolvedValue({ ok: true, data: myCourse({ course, itemCounts }) });
    vi.mocked(readMyOutline).mockResolvedValue({ ok: true, data });
  };

  it('shows its modules, and starts with the first item still to do', async () => {
    holds(outline());
    await open();
    expect(heading()).toBe('Sales onboarding');
    expect(screen.getByRole('link', { name: 'Start Price objections' }).getAttribute('href')).toBe(
      `/courses/${COURSE_ID}/items/${ITEMS.objections}`,
    );
  });

  it('opens a course of one item as that item, with no list', async () => {
    holds(only(ITEMS.pricing));
    await open();
    expect(heading()).toBe('Sales onboarding');
    expect(screen.getByText('About selling.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Open the page/ })).toBeTruthy();
    expect(screen.queryByText('In this course')).toBeNull();
  });

  it('says why when its modules cannot be read', async () => {
    holds(outline());
    vi.mocked(readMyOutline).mockResolvedValue({
      ok: false,
      failure: { code: 'internal', status: 500, requestId: null },
    });
    await open();
    expect(heading()).toBe('Something went wrong');
  });

  it('is not asked for its modules when it is a course from before', async () => {
    await open();
    expect(readMyOutline).not.toHaveBeenCalled();
  });
});

describe('the browser tab of a course page', () => {
  it('names the course', async () => {
    expect(await generateMetadata(props())).toEqual({ title: 'Fire safety at work · Open LMS' });
  });

  it('does not name a course the person cannot see', async () => {
    fail({ code: 'not_enrolled', status: 403 });
    expect(await generateMetadata(props())).toEqual({ title: 'Course · Open LMS' });
  });
});
