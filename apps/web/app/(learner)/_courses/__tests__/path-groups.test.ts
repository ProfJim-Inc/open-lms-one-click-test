import type { MyCourse } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { myCourse } from '../../../../test/learning';
import { aLearnerPath } from '../../../../test/learner-paths';
import { dueOfRow, groupCourses } from '../path-groups';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const named = (n: number) => ({ id: id(n), title: `Course ${n}` });
const item = (n: number, over: Partial<MyCourse> = {}): MyCourse =>
  myCourse({ enrolmentId: `row ${n}`, course: { ...myCourse().course, ...named(n) }, ...over });
const DUE = '2027-01-08T23:59:59.000Z';
const SOONER = '2026-12-30T23:59:59.000Z';

describe('courses by learning path', () => {
  it('shows what is left of a path, with its numbers, and the rest below', () => {
    const { groups, singles } = groupCourses(
      [item(1, { state: 'completed' }), item(2), item(3), item(4)],
      [aLearnerPath('First month', [named(1), named(3), named(2)], { done: 1 })],
    );
    expect(groups[0]?.steps.map(({ place, title }) => [place, title])).toEqual([
      [2, 'Course 3'],
      [3, 'Course 2'],
    ]);
    // The finished one is found under Finished, where a course on its own would be.
    expect(singles.map(({ key }) => key)).toEqual(['row 1', 'row 4']);
  });

  it('shows a finished path whole', () => {
    const { groups, singles } = groupCourses(
      [item(1, { state: 'completed' }), item(2, { state: 'completed' })],
      [aLearnerPath('First month', [named(1), named(2)], { done: 2 })],
    );
    expect(groups[0]).toMatchObject({ isDone: true, done: 2, total: 2 });
    expect(groups[0]?.steps).toHaveLength(2);
    expect(singles).toEqual([]);
  });

  it('links a course that is further down the list than was read', () => {
    const { groups } = groupCourses([], [aLearnerPath('First month', [named(1)])]);
    expect(groups[0]?.steps[0]).toMatchObject({ row: null, href: `/courses/${id(1)}` });
  });

  it('gives the next course no number when the path was not read whole', () => {
    const path = aLearnerPath('First month', [named(3)], { completedCourses: 2, totalCourses: 6 });
    const [group] = groupCourses([item(3)], [path]).groups;
    expect(group).toMatchObject({ isWhole: false, steps: [{ title: 'Course 3', place: null }] });
  });

  it('is every course on its own when there are no paths or they could not be read', () => {
    for (const paths of [[], null, undefined]) {
      expect(groupCourses([item(1), item(2)], paths)).toMatchObject({
        groups: [],
        singles: [{ key: 'row 1' }, { key: 'row 2' }],
      });
    }
  });

  it('takes the soonest date for a course in two paths', () => {
    const { groups } = groupCourses(
      [item(1)],
      [
        aLearnerPath('Later', [named(1)], { dueAt: DUE }),
        aLearnerPath('Sooner', [named(1)], { dueAt: SOONER, overdue: true }),
        aLearnerPath('Never', [named(1)]),
      ],
    );
    const row = groups[0]?.steps[0]?.row;
    expect(row && dueOfRow(groups, row)).toEqual({ at: SOONER, overdue: true });
  });
});
