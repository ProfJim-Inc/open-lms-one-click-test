import { describe, expect, it } from 'vitest';
import { countText, describe as described } from '../assign-copy';

const counts = (people: number, alreadyEnrolled: number) =>
  countText({ people, alreadyEnrolled, wouldEnrol: people - alreadyEnrolled });

describe('what assigning would do', () => {
  it.each([
    [12, 0, '12 people will get this course.'],
    [1, 0, '1 person will get this course.'],
    [12, 3, '9 people will get this course. 3 more have it already.'],
    [2, 1, '1 person will get this course. 1 more has it already.'],
    [12, 12, 'All 12 people in it have this course already.'],
    [1, 1, 'The 1 person in it has this course already.'],
    [0, 0, 'Nobody is in it yet. People get this course when they join.'],
  ])('for %i people with %i enrolled', (people, enrolled, text) => {
    expect(counts(people, enrolled)).toBe(text);
  });
});

describe('the line under a choice', () => {
  it('says how big a group is, and where a team sits', () => {
    const unit = { kind: 'unit', id: 'u', name: 'East', unitKind: 'team' } as const;
    expect(described({ kind: 'group', id: 'g', name: 'Club', memberCount: 1 })).toBe(
      'Group, 1 person',
    );
    expect(described({ ...unit, path: 'Sales / North' })).toBe('Team in Sales / North');
    expect(described({ ...unit, unitKind: 'division', path: '' })).toBe('Division');
  });
});
