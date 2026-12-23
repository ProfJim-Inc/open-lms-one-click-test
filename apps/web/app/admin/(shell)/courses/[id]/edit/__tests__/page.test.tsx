import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aCoach,
  aCourse,
  anOtherCourse,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  COURSE_ID,
} from '../../../../../../../test/courses';
import { signedInAs } from '../../../../../../../test/me';
import { renderInTheme } from '../../../../../../../test/render';
import type { Course } from '../../../../../../_api/course-shape';
import { loadMe } from '../../../../../../_api/me';
import { loadCourseView } from '../../../_course/load';
import EditPage from '../page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => `/admin/courses/${COURSE_ID}/edit`,
}));
vi.mock('../../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../../_api/courses', () => ({ loadCategoryNames: async () => ['Sales'] }));
vi.mock('../../../_course/load', () => ({ loadCourseView: vi.fn() }));
vi.mock('../../../_actions/actions', () => ({ changeCourseAction: vi.fn() }));

const open = (course: Course = aCourse()) => {
  vi.mocked(loadCourseView).mockResolvedValue({ kind: 'course', course });
  return EditPage({ params: Promise.resolve({ id: COURSE_ID }) });
};

beforeEach(() => vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs('admin')));
afterEach(cleanup);

describe('the page that changes a course', () => {
  it('opens the form for a course the form can change', async () => {
    renderInTheme(await open());
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /^Address/ })).toBeTruthy();
  });

  it.each([
    ['coach', aCoach()],
    ['roleplay', aRoleplay()],
    ['outside tool', aToolCourse()],
    ['package', aPackageCourse('cmi5')],
    ['type it does not know', anOtherCourse()],
  ])('asks for the name and description only for a %s', async (_kind, course) => {
    renderInTheme(await open(course));
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(screen.queryByRole('textbox', { name: /^Address/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });
});
