import type { Assignment } from '@open-lms/contracts';
import { expect, it } from 'vitest';
import { ASSIGNMENT_ID, PATH_ID } from '../../../../../../../test/learning-paths';
import type { AssignmentsView } from '../../_assigned/load';
import type { PathLearnersView } from '../../_learners/load';
import { isGivenOf, showsLearnersOf } from '../PathScreen';

const EVERYONE: Assignment = {
  id: ASSIGNMENT_ID,
  pathId: PATH_ID,
  target: { kind: 'organisation' },
  due: { kind: 'none' },
  createdAt: '2026-12-01T09:00:00.000Z',
};
const assigned = (assignments: Assignment[]): AssignmentsView => ({
  kind: 'assigned',
  assignments,
  more: false,
});
const learners = (count: number): PathLearnersView => ({
  kind: 'learners',
  report: { id: PATH_ID, title: 'Sales', learners: count, completed: 0, overdue: 0 },
  learners: [],
  filter: 'all',
  after: null,
  next: null,
});

it('knows nobody has a path with no assignments', () => {
  expect(isGivenOf({ assigned: assigned([]), learners: null })).toBe(false);
});

it('knows somebody has a path with an assignment', () => {
  expect(isGivenOf({ assigned: assigned([EVERYONE]), learners: null })).toBe(true);
});

it('goes by the learners for someone who may see progress but not who has the path', () => {
  expect(isGivenOf({ assigned: null, learners: learners(2) })).toBe(true);
});

it('does not say nobody has the path from no learners, as an empty group may have it', () => {
  expect(isGivenOf({ assigned: null, learners: learners(0) })).toBeNull();
});

it('does not guess for someone who may see neither', () => {
  expect(isGivenOf({ assigned: null, learners: null })).toBeNull();
});

it('leaves out progress while nobody has the path', () => {
  expect(showsLearnersOf({ assigned: assigned([]), learners: learners(0) })).toBe(false);
});

it('shows progress once somebody has the path', () => {
  expect(showsLearnersOf({ assigned: assigned([EVERYONE]), learners: learners(1) })).toBe(true);
});

it('shows progress to someone who may not see who has the path', () => {
  expect(showsLearnersOf({ assigned: null, learners: learners(0) })).toBe(true);
});
