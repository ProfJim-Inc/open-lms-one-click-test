import type { Assignment } from '@open-lms/contracts';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ASSIGNMENT_ID, PATH_ID } from '../../../../../../../test/learning-paths';
import { renderInTheme } from '../../../../../../../test/render';
import { PathAssigned, type PathAssignedProps } from '../PathAssigned';
import { assignStepOf } from '../step';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../_actions/actions', () => ({}));

afterEach(cleanup);

const EVERYONE: Assignment = {
  id: ASSIGNMENT_ID,
  pathId: PATH_ID,
  target: { kind: 'organisation' },
  due: { kind: 'none' },
  createdAt: '2026-12-01T09:00:00.000Z',
};
const nobody: PathAssignedProps['view'] = { kind: 'assigned', assignments: [], more: false };
const everyone: PathAssignedProps['view'] = { ...nobody, assignments: [EVERYONE] };
const show = (hasCourses: boolean, view: PathAssignedProps['view'] = nobody) =>
  renderInTheme(<PathAssigned pathId={PATH_ID} view={view} canAssign hasCourses={hasCourses} />);
const reason = () => document.getElementById(assign().getAttribute('aria-describedby') ?? '');
const problem: PathAssignedProps['view'] = {
  kind: 'problem',
  problem: { kind: 'unavailable', reason: 'network' },
};
const assign = () => screen.getByRole('button', { name: 'Assign' }) as HTMLButtonElement;

it('waits to assign a path that has no courses', () => {
  expect(assignStepOf(false, nobody)).toBe('wait');
});

it('makes assigning the next step once the path has courses and nobody has it', () => {
  expect(assignStepOf(true, nobody)).toBe('next');
});

it('counts assigning as done once somebody has the path', () => {
  expect(assignStepOf(true, everyone)).toBe('done');
});

it('does not hold up assigning a path with courses while who has it is not known', () => {
  expect(assignStepOf(true, problem)).toBe('done');
});

it('waits to assign a path with no courses while who has it is not known', () => {
  expect(assignStepOf(false, problem)).toBe('wait');
});

it('says why Assign cannot be used on a path with no courses', () => {
  show(false);
  expect(assign().disabled).toBe(true);
  expect(assign().getAttribute('aria-describedby')).toBeTruthy();
  expect(reason()?.textContent).toBe('Add a course first, then assign the path.');
});

it('says why Assign waits on a path with no courses when who has it cannot be read', () => {
  show(false, problem);
  expect(assign().disabled).toBe(true);
  expect(reason()?.textContent).toBe('Add a course first, then assign the path.');
});

it('lets a path with courses be assigned', () => {
  show(true);
  expect(assign().disabled).toBe(false);
});
