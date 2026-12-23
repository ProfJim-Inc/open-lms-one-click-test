import type { AuditParty } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { placeName } from '../place-name';

const COURSE: AuditParty = {
  type: 'course',
  id: '11111111-1111-4111-8111-111111111101',
  name: 'Fire safety',
  status: 'active',
};

describe('where a change to a person was made', () => {
  it.each([
    [{}, 'Fire safety'],
    [{ status: 'deleted' as const }, 'Fire safety (deleted since)'],
    [{ status: 'deleted' as const, name: null }, 'a deleted course'],
    [{ name: null }, 'a course'],
  ])('has a name for it, never an id (%o)', (changes, expected) => {
    expect(placeName('course', { ...COURSE, ...changes })).toBe(expected);
  });

  it('has words when an older API sends no place', () => {
    expect(placeName('course', undefined)).toBe('a course');
  });
});
