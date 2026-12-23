import { permissionsOf } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { abilitiesOf } from '../abilities';

const NOTHING = { readProgress: false, enrol: false, remove: false };
const EVERYTHING = { readProgress: true, enrol: true, remove: true };

describe('what a person may do around a course', () => {
  it.each([
    ['an IT admin', ['it_admin'], EVERYTHING],
    ['an admin', ['admin'], EVERYTHING],
    ['an author, who manages courses only', ['author'], NOTHING],
    ['a manager, who reads progress', ['manager'], { ...NOTHING, readProgress: true }],
    ['a person with no role', [], NOTHING],
  ])('%s', (_name, roles, expected) => {
    expect(abilitiesOf(permissionsOf(roles))).toEqual(expected);
  });

  it('offers no enrolling to someone who cannot look people up', () => {
    expect(abilitiesOf(['enrolments.manage'])).toEqual({ ...NOTHING, remove: true });
  });
});
