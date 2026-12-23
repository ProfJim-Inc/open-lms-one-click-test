import { describe, expect, it } from 'vitest';
import { ROLES } from '../access.js';
import { NO_ROLE, PEOPLE_ROLE_FILTERS, PeopleQuery, PersonRoleParams } from '../people.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

describe('the role filter of the people list', () => {
  it('takes a value for people nobody gave a role', () => {
    expect(PeopleQuery.parse({ role: NO_ROLE }).role).toBe('none');
  });

  it.each(ROLES)('still takes the role %s', (role) => {
    expect(PeopleQuery.parse({ role }).role).toBe(role);
  });

  it('offers every role, then the value for none', () => {
    expect(PEOPLE_ROLE_FILTERS).toEqual([...ROLES, NO_ROLE]);
  });

  it.each(['learner', 'NONE', ''])('refuses %j', (role) => {
    expect(PeopleQuery.safeParse({ role }).success).toBe(false);
  });

  it('is not a role a person can be given', () => {
    expect(PersonRoleParams.safeParse({ id: ID, role: NO_ROLE }).success).toBe(false);
  });
});
