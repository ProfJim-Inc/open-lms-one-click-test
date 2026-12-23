import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { pathCourses, PATH_ID } from '../../../../../../../test/learning-paths';
import { renderInTheme } from '../../../../../../../test/render';
import { PathCourses } from '../PathCourses';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../_actions/actions', () => ({
  changeOrderAction: vi.fn(),
  findCoursesAction: vi.fn(),
}));

const HIDDEN = /Learners do not see this path/;
const drafts = pathCourses(1).map((course) => ({ ...course, published: false }));
const show = (courses = pathCourses(1, 2)) =>
  renderInTheme(<PathCourses pathId={PATH_ID} courses={courses} />);
const steps = () => screen.queryByRole('list', { name: 'How to set up this path' });
const adds = () => screen.queryAllByRole('button', { name: 'Add courses' });

afterEach(cleanup);

it('says that learners do not see a path with only drafts', () => {
  show(drafts);
  expect(screen.getByText(HIDDEN)).toBeTruthy();
});

it('leaves that to the steps while the path has no courses', () => {
  show([]);
  expect(screen.queryByText(HIDDEN)).toBeNull();
});

it('does not say so once one course is published', () => {
  show([...drafts, ...pathCourses(2)]);
  expect(screen.queryByText(HIDDEN)).toBeNull();
});

it('shows a path with no courses the steps to set it up', () => {
  show([]);
  expect(steps()).toBeTruthy();
});

it('gives a path with no courses one way to add them', () => {
  show([]);
  expect(adds()).toHaveLength(1);
});

it('does not show the steps once the path has courses', () => {
  show();
  expect(steps()).toBeNull();
});

it('keeps a way to add courses once the path has some', () => {
  show();
  expect(adds()).toHaveLength(1);
});
