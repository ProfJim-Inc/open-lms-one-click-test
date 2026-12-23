import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { AttemptProgress, MyCourse } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_ID,
  attemptProgress,
  COURSE_ID,
  legacyCourse,
  linkCourse,
} from '../../../../test/learning';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { confirmFinished, launch, readCourse, type ClientResult } from '../../_client/learner-api';
import { CourseView } from '../CourseView';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  readCourse: vi.fn(),
  confirmFinished: vi.fn(),
  launch: vi.fn(),
  sendProgress: vi.fn(),
}));

const DONE = '2026-12-05T10:00:00.000Z';
const OPEN = 'Open the page (opens in a new tab)';
const FINISHED = 'I have finished';
const COMPLETED = 'Course completed';
const PATHS = { signInPath: null, signOutPath: null };
const started = (rule: 'on_open' | 'on_confirm') =>
  linkCourse(rule, { state: 'in_progress', attempt: attemptProgress() });
const completed = (rule: 'on_open' | 'on_confirm') =>
  linkCourse(rule, {
    state: 'completed',
    completedAt: DONE,
    attempt: attemptProgress({ completedAt: DONE, progress: 1 }),
  });
const show = (course: MyCourse) => renderInTheme(<CourseView course={course} paths={PATHS} />);
const form = () => {
  const found = screen.getByRole('button', { name: /^Open the page/ }).closest('form');
  if (found === null) {
    throw new Error('no form');
  }
  return found;
};
const reads = (course: MyCourse) =>
  vi.mocked(readCourse).mockResolvedValue({ ok: true, data: course });
const confirms = (result: ClientResult<AttemptProgress>) =>
  vi.mocked(confirmFinished).mockResolvedValue(result);
const refuses = (code: string, status: number) =>
  confirms({ ok: false, failure: { code, status, requestId: null } });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  resetNavigation(`/courses/${COURSE_ID}`);
  vi.mocked(readCourse)
    .mockReset()
    .mockResolvedValue({ ok: true, data: linkCourse('on_open') });
  vi.mocked(confirmFinished).mockReset();
  vi.mocked(launch).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a link course before it is opened', () => {
  it('names the site the page is on', () => {
    show(linkCourse('on_open'));
    expect(screen.getByText('It opens in a new tab at intranet.example.org.')).toBeTruthy();
  });

  it('is not complete just because the learner is looking at it', () => {
    show(linkCourse('on_open'));
    expect(screen.getByText('It counts as completed once you open it.')).toBeTruthy();
    expect(screen.queryByText(COMPLETED)).toBeNull();
  });

  it('asks the server for nothing while it is drawn', () => {
    show(linkCourse('on_open'));
    expect(launch).not.toHaveBeenCalled();
    expect(readCourse).not.toHaveBeenCalled();
  });

  it('opens the page with a form the click itself submits into a new tab', () => {
    show(linkCourse('on_open'));
    expect(form().getAttribute('action')).toBe(`/learner-api/me/courses/${COURSE_ID}/open`);
    expect(form().getAttribute('method')).toBe('post');
    expect(form().getAttribute('target')).toBe('_blank');
  });

  it('gives the new tab no handle on this one', () => {
    show(linkCourse('on_open'));
    expect(form().getAttribute('rel')).toBe('noopener');
  });

  // With noreferrer the browser sends `Origin: null`, which the same-origin check refuses
  // wherever there is no Sec-Fetch-Site: plain HTTP, and older Safari.
  it('lets the browser say where the form comes from', () => {
    show(linkCourse('on_open'));
    expect(form().getAttribute('rel')).not.toMatch(/noreferrer/);
  });

  it('says in the button’s name that it opens a new tab', () => {
    show(linkCourse('on_open'));
    expect(screen.getByRole('button', { name: OPEN }).getAttribute('type')).toBe('submit');
  });
});

describe('a page that could not be opened', () => {
  beforeEach(() => window.history.replaceState(null, '', `/courses/${COURSE_ID}?open=failed`));

  it('says so once, and takes the note out of the address so a reload does not repeat it', () => {
    renderInTheme(<CourseView course={linkCourse('on_open')} paths={PATHS} openFailed />);
    expect(screen.getByText('The page could not be opened. Try again.')).toBeTruthy();
    expect(window.location.pathname).toBe(`/courses/${COURSE_ID}`);
    expect(window.location.search).toBe('');
  });

  it('tells the router the clean address too, so a later refresh does not bring the note back', () => {
    // Next skips its own bookkeeping for a state it wrote itself.
    window.history.replaceState({ __NA: true }, '');
    const replace = vi.spyOn(window.history, 'replaceState');
    renderInTheme(<CourseView course={linkCourse('on_open')} paths={PATHS} openFailed />);
    expect(replace).toHaveBeenCalledExactlyOnceWith(null, '', `/courses/${COURSE_ID}`);
    replace.mockRestore();
  });

  it('stops saying so once the course has been opened after all', async () => {
    reads(completed('on_open'));
    renderInTheme(<CourseView course={linkCourse('on_open')} paths={PATHS} openFailed />);
    fireEvent.submit(form());
    await pass(1000);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
    expect(screen.queryByText(/could not be opened/)).toBeNull();
  });
});

describe('opening the page of a course that completes on open', () => {
  it('says the page opened, then shows the completion the server recorded', async () => {
    reads(completed('on_open'));
    show(linkCourse('on_open'));
    fireEvent.submit(form());
    expect(screen.getByText('The page is opening in a new tab.')).toBeTruthy();
    expect(screen.queryByText(COMPLETED)).toBeNull();
    await pass(1000);
    expect(screen.getByText(COMPLETED).closest('[role="status"]')).not.toBeNull();
    expect(readCourse).toHaveBeenCalledWith(COURSE_ID);
  });

  it('keeps asking for a little while when the launch has not landed yet', async () => {
    show(linkCourse('on_open'));
    fireEvent.submit(form());
    await pass(1000);
    reads(completed('on_open'));
    await pass(2000);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
  });

  it('asks again when the learner comes back to this tab', async () => {
    show(linkCourse('on_open'));
    fireEvent.submit(form());
    await pass(60_000);
    const before = vi.mocked(readCourse).mock.calls.length;
    reads(completed('on_open'));
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(vi.mocked(readCourse).mock.calls.length).toBe(before + 1);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
  });

  it('stops asking once the server has answered with the completion', async () => {
    reads(completed('on_open'));
    show(linkCourse('on_open'));
    fireEvent.submit(form());
    await pass(1000);
    await pass(60_000);
    expect(readCourse).toHaveBeenCalledTimes(1);
  });

  it('lets a second press through only after two seconds, so a double click opens one tab', async () => {
    show(linkCourse('on_open'));
    expect(fireEvent.submit(form())).toBe(true);
    expect(fireEvent.submit(form())).toBe(false);
    await pass(2000);
    expect(fireEvent.submit(form())).toBe(true);
  });

  it('does not move focus when the completion arrives', async () => {
    reads(completed('on_open'));
    show(linkCourse('on_open'));
    const button = screen.getByRole('button', { name: OPEN });
    button.focus();
    fireEvent.submit(form());
    await pass(1000);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Open the page/ }));
  });

  it('asks the server for the page again so My courses is not stale', async () => {
    reads(completed('on_open'));
    show(linkCourse('on_open'));
    fireEvent.submit(form());
    await pass(1000);
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('a course the learner marks as finished', () => {
  it('does not offer "I have finished" before the page was opened', () => {
    show(linkCourse('on_confirm'));
    expect(screen.queryByRole('button', { name: FINISHED })).toBeNull();
    expect(screen.getByText(/come back here and choose I have finished/)).toBeTruthy();
  });

  it('offers it once the server knows the page was opened', async () => {
    reads(started('on_confirm'));
    show(linkCourse('on_confirm'));
    fireEvent.submit(form());
    await pass(1000);
    expect(screen.getByRole('button', { name: FINISHED })).toBeTruthy();
    expect(screen.queryByText(COMPLETED)).toBeNull();
  });

  it('completes on the server’s word after the press', async () => {
    confirms({ ok: true, data: attemptProgress({ completedAt: DONE, progress: 1 }) });
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(confirmFinished).toHaveBeenCalledWith(ATTEMPT_ID);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: FINISHED })).toBeNull();
  });

  it('is not complete when the server answers without a completion', async () => {
    confirms({ ok: true, data: attemptProgress() });
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(screen.queryByText(COMPLETED)).toBeNull();
  });

  it('sends one confirmation however often it is pressed', async () => {
    confirms({ ok: true, data: attemptProgress({ completedAt: DONE, progress: 1 }) });
    show(started('on_confirm'));
    const button = screen.getByRole('button', { name: FINISHED });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await pass(0);
    expect(confirmFinished).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the server fails', 'internal', 500],
    ['the sign-in server is down', 'auth_unavailable', 503],
    ['the connection drops', 'offline', 0],
  ])('says it did not save when %s, and can be pressed again', async (_name, code, status) => {
    refuses(code, status);
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(screen.getByText('That did not save. Try again.')).toBeTruthy();
    confirms({ ok: true, data: attemptProgress({ completedAt: DONE, progress: 1 }) });
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
    expect(screen.queryByText('That did not save. Try again.')).toBeNull();
  });

  it.each([
    ['the enrolment was removed', 'not_enrolled', 403, 'You are no longer enrolled in this course'],
    [
      'the course was taken offline',
      'course_not_published',
      409,
      'This course is not available right now',
    ],
    ['the sign-in ended', 'unauthenticated', 401, 'You are signed out'],
    ['the attempt is gone', 'not_found', 404, 'This course does not exist'],
    ['the report was refused', 'forbidden', 403, 'Something went wrong'],
  ])('replaces the page with a clear message when %s', async (_name, code, status, title) => {
    refuses(code, status);
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: FINISHED })).toBeNull();
    expect(document.activeElement?.textContent).toContain(title);
  });

  it('reads the course again when the rule changed under it', async () => {
    refuses('conflict', 409);
    reads(started('on_open'));
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(readCourse).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: FINISHED })).toBeNull();
  });

  it.each([
    ['the account was turned off', 'deactivated', 403],
    ['the person was taken off the list', 'not_registered', 403],
  ])('asks the server for the whole page again when %s', async (_name, code, status) => {
    refuses(code, status);
    show(started('on_confirm'));
    fireEvent.click(screen.getByRole('button', { name: FINISHED }));
    await pass(0);
    expect(navigation.refresh).toHaveBeenCalled();
  });
});

describe('a completed link course', () => {
  it('says so, with when, in a status region', () => {
    show(completed('on_confirm'));
    const banner = screen.getByText(COMPLETED).closest('[role="status"]');
    expect(banner?.querySelector('time')?.getAttribute('datetime')).toBe(DONE);
  });

  it('can be opened again and offers nothing to confirm', () => {
    show(completed('on_confirm'));
    expect(
      screen.getByRole('button', { name: 'Open the page again (opens in a new tab)' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: FINISHED })).toBeNull();
  });

  it('offers the way back to My courses', () => {
    show(completed('on_open'));
    const links = screen.getAllByRole('link', { name: /My courses/ });
    expect(links.every((link) => link.getAttribute('href') === '/courses')).toBe(true);
  });

  it('cannot be opened once the course is taken offline', () => {
    show({ ...completed('on_open'), available: false });
    expect(screen.queryByRole('button', { name: /^Open the page/ })).toBeNull();
    expect(screen.getByText(/no longer available/)).toBeTruthy();
  });
});

it('shows a course completed before it had content as completed, with nothing to start', () => {
  show(legacyCourse());
  expect(screen.getByRole('heading', { name: 'Manual handling' })).toBeTruthy();
  expect(screen.getByText('Course completed')).toBeTruthy();
  expect(screen.getByText(/no longer available/)).toBeTruthy();
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(document.body.textContent).not.toMatch(/Video|Web page|completed once|completed when/);
});

it('shows the description the author wrote', () => {
  const course = linkCourse('on_open');
  show({ ...course, course: { ...course.course, description: 'Read before your first shift.' } });
  expect(screen.getByText('Read before your first shift.')).toBeTruthy();
});
