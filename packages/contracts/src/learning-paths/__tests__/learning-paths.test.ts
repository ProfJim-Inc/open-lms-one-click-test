import { describe, expect, it } from 'vitest';
import {
  ChangeAssignmentBody,
  CreatePathBody,
  MAX_DUE_DAYS,
  MAX_PATH_COURSES,
  NewAssignmentBody,
  PathLearnersQuery,
  SetPathCoursesBody,
  UpdatePathBody,
} from '../index.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const OTHER = '11111111-1111-1111-1111-111111111111';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('a new path', () => {
  it('needs a title of one line, trimmed', () => {
    expect(CreatePathBody.parse({ title: '  Compliance 2027 ' })).toEqual({
      title: 'Compliance 2027',
    });
    expect(CreatePathBody.safeParse({ title: '   ' }).success).toBe(false);
    expect(CreatePathBody.safeParse({ title: 'a\nb' }).success).toBe(false);
    expect(CreatePathBody.safeParse({ title: 'x'.repeat(201) }).success).toBe(false);
  });

  it('takes nothing else', () => {
    expect(CreatePathBody.safeParse({ title: 'A', published: true }).success).toBe(false);
  });

  it('is changed by at least one field', () => {
    expect(UpdatePathBody.safeParse({}).success).toBe(false);
    expect(UpdatePathBody.parse({ description: null })).toEqual({ description: null });
  });
});

describe('the courses of a path', () => {
  it('are a list in order, each course once', () => {
    expect(SetPathCoursesBody.parse({ courseIds: [OTHER, ID] })).toEqual({
      courseIds: [OTHER, ID],
    });
    expect(SetPathCoursesBody.safeParse({ courseIds: [ID, ID] }).success).toBe(false);
  });

  it('counts one id in capitals and in small letters as the same course', () => {
    const courseIds = [ID, ID.toUpperCase()];
    expect(SetPathCoursesBody.safeParse({ courseIds }).success).toBe(false);
  });

  it('can be emptied, and hold at most fifty', () => {
    expect(SetPathCoursesBody.safeParse({ courseIds: [] }).success).toBe(true);
    const many = Array.from({ length: MAX_PATH_COURSES + 1 }, (_, n) => id(n));
    expect(SetPathCoursesBody.safeParse({ courseIds: many.slice(1) }).success).toBe(true);
    expect(SetPathCoursesBody.safeParse({ courseIds: many }).success).toBe(false);
  });
});

const assign = (target: unknown, due: unknown = { kind: 'none' }) =>
  NewAssignmentBody.safeParse({ target, due }).success;

describe('who a path is given to', () => {
  it.each([
    ['a person', { kind: 'person', userId: ID }],
    ['a group', { kind: 'group', groupId: ID }],
    ['a unit and the units below', { kind: 'unit', orgUnitId: ID, includeDescendants: true }],
    ['the organisation', { kind: 'organisation' }],
  ])('can be %s', (_what, target) => {
    expect(assign(target)).toBe(true);
  });

  it.each([
    ['a person without an id', { kind: 'person' }],
    ['a unit that does not say about the units below', { kind: 'unit', orgUnitId: ID }],
    ['a person with a group', { kind: 'person', userId: ID, groupId: OTHER }],
  ])('cannot be %s', (_what, target) => {
    expect(assign(target)).toBe(false);
  });
});

describe('a due date', () => {
  const person = { kind: 'person', userId: ID };

  it('is none, a fixed instant with its offset, or a number of days', () => {
    expect(assign(person, { kind: 'none' })).toBe(true);
    expect(assign(person, { kind: 'fixed', at: '2027-01-31T23:59:59+01:00' })).toBe(true);
    expect(assign(person, { kind: 'fixed', at: '2027-01-31T22:59:59Z' })).toBe(true);
    expect(assign(person, { kind: 'relative', days: 30 })).toBe(true);
  });

  it('is never a day without a time, whose time zone nobody would know', () => {
    expect(assign(person, { kind: 'fixed', at: '2027-01-31' })).toBe(false);
    expect(assign(person, { kind: 'fixed', at: '2027-01-31T23:59:59' })).toBe(false);
  });

  it('is in a year the database and the pages can hold, in UTC', () => {
    const fits = (at: string) => assign(person, { kind: 'fixed', at });
    expect(fits('2999-12-31T23:59:59Z')).toBe(true);
    expect(fits('2999-12-31T23:59:59-01:00')).toBe(false);
    expect(fits('9999-12-31T00:00:00Z')).toBe(false);
    expect(fits('0000-01-01T00:00:00Z')).toBe(false);
  });

  it('counts whole days, from one to ten years', () => {
    expect(assign(person, { kind: 'relative', days: 0 })).toBe(false);
    expect(assign(person, { kind: 'relative', days: 1.5 })).toBe(false);
    expect(assign(person, { kind: 'relative', days: MAX_DUE_DAYS })).toBe(true);
    expect(assign(person, { kind: 'relative', days: MAX_DUE_DAYS + 1 })).toBe(false);
  });

  it('is always sent when changed: no due date is said as none', () => {
    expect(ChangeAssignmentBody.safeParse({}).success).toBe(false);
    expect(ChangeAssignmentBody.safeParse({ due: { kind: 'none' } }).success).toBe(true);
  });
});

describe('the people on a path', () => {
  it('are everyone unless only the late ones are asked for', () => {
    expect(PathLearnersQuery.parse({}).status).toBe('all');
    expect(PathLearnersQuery.parse({ status: 'overdue' }).status).toBe('overdue');
    expect(PathLearnersQuery.safeParse({ status: 'late' }).success).toBe(false);
  });
});
