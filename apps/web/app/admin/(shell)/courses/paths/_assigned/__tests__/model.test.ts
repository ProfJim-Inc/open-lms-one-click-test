import type { Assignment } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { ASSIGNMENT_ID, PATH_ID } from '../../../../../../../test/learning-paths';
import { draftOf, dueOf, NO_DUE, toRow } from '../model';

const NOW = new Date('2026-12-23T18:00:00.000Z');
const TODAY_ENDS = '2026-12-23T23:59:59.000Z';
const fixed = (date: string) => dueOf({ ...NO_DUE, kind: 'fixed', date }, NOW);
const relative = (days: string) => dueOf({ ...NO_DUE, kind: 'relative', days }, NOW);

describe('a due date as someone fills it in', () => {
  it('lasts until the day ends, so today still counts', () => {
    expect(fixed('2026-12-23')).toEqual({ kind: 'fixed', at: TODAY_ENDS });
    expect(fixed('2026-12-22')).toBeNull();
    expect(fixed('')).toBeNull();
  });

  it('is a whole number of days within what the API takes', () => {
    expect(relative(' 14 ')).toEqual({ kind: 'relative', days: 14 });
    expect(['0', '-3', '1.5', '', 'two', '99999'].map(relative)).toEqual(Array(6).fill(null));
  });

  it('can be left out', () => {
    expect(dueOf(NO_DUE, NOW)).toEqual({ kind: 'none' });
  });

  it.each([
    { kind: 'none' },
    { kind: 'relative', days: 30 },
    { kind: 'fixed', at: TODAY_ENDS },
  ] as const)('comes back as it was saved: $kind', (due) => {
    expect(dueOf(draftOf(due), NOW)).toEqual(due);
  });
});

describe('who has the path, as a row', () => {
  const row = (target: Assignment['target']) =>
    toRow({
      id: ASSIGNMENT_ID,
      pathId: PATH_ID,
      target,
      due: { kind: 'relative', days: 1 },
      createdAt: TODAY_ENDS,
    });

  it('says who and by when', () => {
    expect(row({ kind: 'organisation' })).toMatchObject({
      name: 'Everyone',
      caption: 'All people in your organisation • Due 1 day after each person gets it',
    });
    expect(
      row({ kind: 'unit', orgUnitId: PATH_ID, includeDescendants: false, name: 'Sales' }).caption,
    ).toContain('Team, without the teams below it');
  });
});
