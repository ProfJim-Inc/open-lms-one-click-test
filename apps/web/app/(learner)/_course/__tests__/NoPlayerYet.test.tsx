import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptProgress, COURSE_ID, launchedCourse, newerCourse } from '../../../../test/learning';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import type { MyCourse } from '../../../_api/my-course';
import { launch, readCourse } from '../../_client/learner-api';
import { CourseView } from '../CourseView';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  readCourse: vi.fn(),
  launch: vi.fn(),
}));

const DONE = '2026-12-05T10:00:00.000Z';
const NOT_HERE_YET = 'This course cannot be opened here yet';
const KINDS = ['coach', 'roleplay'] as const;
const PATHS = { signInPath: null, signOutPath: null };
const show = (course: MyCourse) => renderInTheme(<CourseView course={course} paths={PATHS} />);

beforeEach(() => {
  resetNavigation(`/courses/${COURSE_ID}`);
  vi.mocked(readCourse).mockReset();
  vi.mocked(launch).mockReset();
});
afterEach(cleanup);

describe.each(KINDS)('the page of a %s course, which has no player here yet', (kind) => {
  it('says under a heading that it cannot be opened here yet', () => {
    show(launchedCourse(kind));
    expect(screen.getByRole('heading', { level: 2, name: NOT_HERE_YET })).toBeTruthy();
  });

  it('does not say the course is gone', () => {
    show(launchedCourse(kind));
    expect(screen.queryByText(/no longer available/)).toBeNull();
  });

  it('says the enrolment stands and who to ask', () => {
    show(launchedCourse(kind));
    expect(screen.getByText(/You are still enrolled/)).toBeTruthy();
    expect(screen.getByText('Ask the person who runs your courses how to open it.')).toBeTruthy();
  });

  it('offers nothing to press', () => {
    show(launchedCourse(kind));
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('asks the server for nothing', () => {
    show(launchedCourse(kind));
    expect(launch).not.toHaveBeenCalled();
    expect(readCourse).not.toHaveBeenCalled();
  });

  it('still shows a completion the server recorded', () => {
    const attempt = attemptProgress({ completedAt: DONE, progress: 1 });
    show(launchedCourse(kind, { state: 'completed', completedAt: DONE, attempt }));
    expect(screen.getByText('Course completed')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: NOT_HERE_YET })).toBeTruthy();
  });
});

it('says the same of a course of a type it does not know, and starts nothing', () => {
  show(newerCourse());
  expect(screen.getByRole('heading', { level: 1, name: 'Workplace podcasts' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: NOT_HERE_YET })).toBeTruthy();
  expect(screen.queryAllByRole('button')).toEqual([]);
  expect(launch).not.toHaveBeenCalled();
});
