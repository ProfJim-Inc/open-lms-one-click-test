import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LearnerPath } from '../../../_learning/paths';
import { myCourse } from '../../../../../test/learning';
import { aLearnerPath } from '../../../../../test/learner-paths';
import { resetNavigation } from '../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../test/render';
import { Courses } from '../Courses';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_client/learner-api', () => ({ fetchCourses: vi.fn() }));

const named = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  title: `Course ${n}`,
});
const numbers = (count: number) => Array.from({ length: count }, (_unused, n) => n + 1);
const items = (count: number) =>
  numbers(count).map((n) =>
    myCourse({ enrolmentId: `row ${n}`, course: { ...myCourse().course, ...named(n) } }),
  );
const show = (count: number, paths: LearnerPath[] | null) =>
  renderInTheme(<Courses first={{ items: items(count), nextCursor: null }} paths={paths} />);
const stepsOf = (title: string) =>
  within(screen.getByRole('list', { name: `Courses of ${title}, in order` })).getAllByRole(
    'listitem',
  );
const active = () => screen.getByRole('heading', { level: 2, name: /^Course/ }).textContent;

beforeEach(() => resetNavigation('/courses'));
afterEach(cleanup);

describe('learning paths on My courses', () => {
  const late = aLearnerPath('Safe on site', [named(3), named(2)], {
    dueAt: '2026-12-20T23:59:59.000Z',
    overdue: true,
  });

  it('starts with the next course of the most urgent path', () => {
    show(3, [late]);
    expect(active()).toBe('Course 3');
    expect(stepsOf('Safe on site').map((step) => step.textContent)).toEqual([
      expect.stringMatching(/^1Course 3/),
      expect.stringMatching(/^2Course 2/),
    ]);
    expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 3, name: 'Other courses' })).toBeTruthy();
  });

  it('lets another course of the path be the active one', () => {
    show(3, [late]);
    const [first, second] = stepsOf('Safe on site');
    expect(first && within(first).queryByRole('button')).toBeNull();
    expect(first && within(first).getByText('Active')).toBeTruthy();
    fireEvent.click(within(second as HTMLElement).getByRole('button', { name: /active/i }));
    expect(active()).toBe('Course 2');
    expect(within(second as HTMLElement).getByText('Active')).toBeTruthy();
  });

  it('opens a long path a few courses at a time', () => {
    show(8, [aLearnerPath('Everything', numbers(8).map(named))]);
    expect(stepsOf('Everything')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 8 in this path' }));
    expect(stepsOf('Everything')).toHaveLength(8);
  });

  it('starts with the next course also when it is further down the list', () => {
    const path = aLearnerPath('Everything', [named(9), named(1)]);
    const [next] = items(9).slice(-1);
    const first = { items: items(2), nextCursor: 'more' };
    renderInTheme(<Courses first={first} paths={[path]} next={next} />);
    expect(active()).toBe('Course 9');
  });

  it('puts no later course of a path at the top while the next one is not known', () => {
    show(2, [aLearnerPath('Everything', [named(9), named(1)])]);
    expect(screen.queryByRole('region', { name: 'Active course' })).toBeNull();
    const [, second] = stepsOf('Everything');
    fireEvent.click(within(second as HTMLElement).getByRole('button', { name: /active/i }));
    expect(active()).toBe('Course 1');
  });

  it('says so when some courses of a path could not load', () => {
    show(1, [aLearnerPath('Everything', [named(1)], { completedCourses: 2, totalCourses: 6 })]);
    expect(screen.getByText('Some courses could not load')).toBeTruthy();
  });

  it('keeps a finished path under Finished', () => {
    show(1, [aLearnerPath('Done', [named(2)], { done: 1 })]);
    expect(screen.queryByText('Done')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Finished' }));
    expect(stepsOf('Done')).toHaveLength(1);
  });

  it('says so when paths could not load, and still lists every course', () => {
    show(2, null);
    expect(screen.getByText(/Your learning paths could not load/)).toBeTruthy();
    expect(document.querySelectorAll('[data-course]')).toHaveLength(2);
  });
});
