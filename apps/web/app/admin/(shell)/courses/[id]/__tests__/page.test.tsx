import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aCoach, aCourse, COURSE_ID } from '../../../../../../test/courses';
import { signedInAs } from '../../../../../../test/me';
import { renderInTheme } from '../../../../../../test/render';
import { loadMe } from '../../../../../_api/me';
import { loadAssigned } from '../../_assigned/load';
import { loadCountsOf } from '../../_course/draft-counts';
import { loadCourseView } from '../../_course/load';
import { loadLearners } from '../../_learners/load';
import { loadMayRead } from '../../_mayread/load';
import { loadModules } from '../../_modules/load';
import CoursePage from '../page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => `/admin/courses/${COURSE_ID}`,
}));
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../_assigned/load', () => ({ loadAssigned: vi.fn() }));
vi.mock('../../_course/draft-counts', () => ({ loadCountsOf: vi.fn() }));
vi.mock('../../_course/load', () => ({ loadCourseView: vi.fn() }));
vi.mock('../../_learners/load', () => ({ loadLearners: vi.fn() }));
vi.mock('../../_mayread/load', () => ({ loadMayRead: vi.fn() }));
vi.mock('../../_modules/load', () => ({ loadModules: vi.fn() }));
vi.mock('../../_actions/actions', () => ({}));

const open = async () =>
  renderInTheme(await CoursePage({ params: Promise.resolve({ id: COURSE_ID }) }));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs('admin'));
  vi.mocked(loadCourseView).mockResolvedValue({ kind: 'course', course: aCourse() });
  vi.mocked(loadModules).mockResolvedValue({ kind: 'whole' });
  vi.mocked(loadLearners).mockResolvedValue({
    kind: 'learners',
    rows: [],
    after: null,
    next: null,
  });
});
afterEach(cleanup);

describe('the page of one course', () => {
  it('shows the groups and teams that get the course', async () => {
    vi.mocked(loadAssigned).mockResolvedValue({ kind: 'assigned', rows: [], more: false });
    await open();
    expect(heading()).toBe(aCourse().title);
    expect(screen.getByText('Assigned to')).toBeTruthy();
  });

  it('says who does not see a draft, but not to someone who may not read that', async () => {
    const course = aCourse({ published: false });
    vi.mocked(loadCourseView).mockResolvedValue({ kind: 'course', course });
    vi.mocked(loadAssigned).mockResolvedValue({ kind: 'assigned', rows: [], more: false });
    vi.mocked(loadCountsOf).mockReset().mockResolvedValue({ learners: 2, completed: 0 });
    await open();
    expect(screen.getByText('Not visible to 2 learners.')).toBeTruthy();
    cleanup();
    vi.mocked(loadMe).mockResolvedValue(signedInAs('author'));
    await open();
    expect(screen.queryByText(/Not visible/)).toBeNull();
    expect(loadCountsOf).toHaveBeenCalledTimes(1);
  });

  it('says of a coach that is a draft both who does not see it and what it may read', async () => {
    const course = aCoach({ published: false });
    vi.mocked(loadCourseView).mockResolvedValue({ kind: 'course', course });
    vi.mocked(loadAssigned).mockResolvedValue({ kind: 'assigned', rows: [], more: false });
    vi.mocked(loadCountsOf).mockResolvedValue({ learners: 2, completed: 0 });
    vi.mocked(loadMayRead).mockResolvedValueOnce({
      kind: 'item',
      item: { id: course.id, title: course.title, kind: 'coach', allowed: ['role'] },
    });
    await open();
    expect(screen.getByText('Not visible to 2 learners.')).toBeTruthy();
    expect(screen.getByText('May read: job role')).toBeTruthy();
  });

  it('says the course is gone when it was deleted between the reads', async () => {
    vi.mocked(loadAssigned).mockResolvedValue({ kind: 'missing' });
    await open();
    expect(heading()).toBe('This course does not exist');
  });
});
