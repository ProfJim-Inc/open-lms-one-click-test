import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTIONS,
  AUDIT_LIMITS,
  AuditEventsPage,
  AuditEventsQuery,
  isCursorTime,
  laterThan,
} from '../audit.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const UPPER_ID = '0B8F6A0E-6A55-4D0E-9D55-0D0F5F8F6A01';
const failsAt = (query: unknown) => {
  const result = AuditEventsQuery.safeParse(query);
  return result.success ? undefined : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('AuditEventsQuery', () => {
  it('takes no filter at all and pages 50 at a time', () => {
    expect(AuditEventsQuery.parse({})).toEqual({ limit: AUDIT_LIMITS.defaultPageSize });
  });

  it('takes every filter together, with ids in lower case', () => {
    expect(
      AuditEventsQuery.parse({
        actorType: 'scim_token',
        actorId: UPPER_ID,
        subjectType: 'group',
        subjectId: UPPER_ID,
        action: ['group.created', 'group.deleted'],
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-22T10:00:00.123456+05:30',
        limit: '10',
        cursor: 'abc',
      }),
    ).toEqual({
      actorType: 'scim_token',
      actorId: ID,
      subjectType: 'group',
      subjectId: ID,
      action: ['group.created', 'group.deleted'],
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-22T10:00:00.123456+05:30',
      limit: 10,
      cursor: 'abc',
    });
  });

  it('takes one action as a plain value, and folds repeats', () => {
    expect(AuditEventsQuery.parse({ action: 'role.given' }).action).toEqual(['role.given']);
    expect(AuditEventsQuery.parse({ action: ['role.given', 'role.given'] }).action).toEqual([
      'role.given',
    ]);
  });

  it('can find the setup record for an organisation', () => {
    const subject = { subjectType: 'organisation', subjectId: ID };
    const action = 'organisation.setup_completed';
    expect(AuditEventsQuery.parse({ ...subject, action })).toMatchObject({
      ...subject,
      action: [action],
    });
  });

  it('knows every action and no other', () => {
    for (const action of AUDIT_ACTIONS) {
      expect(failsAt({ action })).toBeUndefined();
    }
    expect(failsAt({ action: 'person.exploded' })).toEqual(['action.0']);
    expect(failsAt({ action: ['role.given', 'Role.Given'] })).toEqual(['action.1']);
  });

  it('refuses more than 20 actions in one search', () => {
    const many = Array.from({ length: AUDIT_LIMITS.actions + 1 }, () => 'role.given');
    expect(failsAt({ action: many })).toEqual(['action']);
  });

  it.each([
    ['a subject type without its id', { subjectType: 'person' }, ['subjectId']],
    ['a subject id without its type', { subjectId: ID }, ['subjectType']],
    [
      'a subject type no change records',
      { subjectType: 'certificate', subjectId: ID },
      ['subjectType'],
    ],
    ['an actor type that is not one', { actorType: 'robot' }, ['actorType']],
    ['an actor id that is not an id', { actorId: 'me' }, ['actorId']],
    ['a filter it does not know', { actorID: ID }, ['']],
    ['the same filter twice', { actorId: [ID, ID] }, ['actorId']],
    ['a page of none', { limit: '0' }, ['limit']],
    ['a page of 101', { limit: '101' }, ['limit']],
    ['an empty cursor', { cursor: '' }, ['cursor']],
    ['a cursor over 512 characters', { cursor: 'a'.repeat(513) }, ['cursor']],
  ])('refuses %s', (_what, query, paths) => {
    expect(failsAt(query)).toEqual(paths);
  });

  it.each([
    ['no offset', '2026-12-01T10:00:00'],
    ['only a date', '2026-12-01'],
    ['a day the month does not have', '2026-02-30T00:00:00Z'],
    ['29 February in a year that is not a leap year', '2100-02-29T00:00:00Z'],
    ['month 13', '2026-13-01T00:00:00Z'],
    ['hour 24', '2026-12-01T24:00:00Z'],
    ['a leap second', '2026-12-31T23:59:60Z'],
    ['year 0', '0000-01-01T00:00:00Z'],
    ['a year before 1970', '1969-12-31T23:59:59Z'],
    ['a five-digit year', '10000-01-01T00:00:00Z'],
    ['more than microseconds', '2026-12-01T00:00:00.1234567Z'],
    ['an offset past 14 hours', '2026-12-01T00:00:00+15:00'],
    ['a lower-case z', '2026-12-01T00:00:00z'],
    ['words', 'yesterday'],
  ])('refuses a time with %s', (_what, from) => {
    expect(failsAt({ from })).toEqual(['from']);
  });

  it('names only the bad end of a range when the other end is good', () => {
    expect(failsAt({ from: '2026-02-30T00:00:00Z', to: '2026-12-01T00:00:00Z' })).toEqual(['from']);
    expect(failsAt({ from: '2026-12-01T00:00:00Z', to: 'yesterday' })).toEqual(['to']);
    expect(failsAt({ from: 'yesterday', to: 'tomorrow' })).toEqual(['from', 'to']);
  });

  it('takes 29 February in a leap year, and the last second of 9999', () => {
    expect(failsAt({ from: '2028-02-29T00:00:00Z' })).toBeUndefined();
    expect(failsAt({ to: '9999-12-31T23:59:59.999999Z' })).toBeUndefined();
  });

  it('reads a space before the offset as the plus a query string turned into it', () => {
    expect(AuditEventsQuery.parse({ from: '2026-12-01T10:00:00 05:30' }).from).toBe(
      '2026-12-01T10:00:00+05:30',
    );
  });

  it('wants the start of the range before its end, comparing the instants', () => {
    expect(failsAt({ from: '2026-12-02T00:00:00Z', to: '2026-12-01T00:00:00Z' })).toEqual(['to']);
    expect(failsAt({ from: '2026-12-01T00:00:00Z', to: '2026-12-01T00:00:00Z' })).toEqual(['to']);
    // 05:00 in India is 23:30 the day before in UTC.
    expect(
      failsAt({ from: '2026-12-01T23:00:00Z', to: '2026-12-02T05:00:00+05:30' }),
    ).toBeUndefined();
    expect(failsAt({ from: '2026-12-01T23:45:00Z', to: '2026-12-02T05:00:00+05:30' })).toEqual([
      'to',
    ]);
    expect(
      failsAt({ from: '2026-12-01T00:00:00.000001Z', to: '2026-12-01T00:00:00.000002Z' }),
    ).toBeUndefined();
  });
});

describe('laterThan', () => {
  it('compares to the microsecond across offsets', () => {
    expect(laterThan('2026-12-01T00:00:00.000002Z', '2026-12-01T00:00:00.000001Z')).toBe(true);
    expect(laterThan('2026-12-01T00:00:00.000001Z', '2026-12-01T00:00:00.000001Z')).toBe(false);
    expect(laterThan('2026-12-01T05:30:00+05:30', '2026-11-30T23:59:59.999999Z')).toBe(true);
  });
});

describe('isCursorTime', () => {
  it('takes only the exact form a page hands out', () => {
    expect(isCursorTime('2026-12-22T10:04:05.123456Z')).toBe(true);
    expect(isCursorTime('2026-12-22T10:04:05Z')).toBe(false);
    expect(isCursorTime('2026-12-22T10:04:05.123456+00:00')).toBe(false);
  });

  it.each([
    ['year 0', '0000-01-01T00:00:00.000000Z'],
    ['year 99', '0099-01-01T00:00:00.000000Z'],
    ['month 13', '2026-13-01T00:00:00.000000Z'],
    ['30 February', '2026-02-30T00:00:00.000000Z'],
  ])('refuses %s', (_what, at) => {
    expect(isCursorTime(at)).toBe(false);
  });
});

describe('AuditEventsPage', () => {
  const party = { type: 'person', id: ID, name: 'Ada', status: 'active' };
  const event = {
    id: ID,
    at: '2026-12-22T10:04:05.123456Z',
    action: 'person.updated',
    actor: party,
    subject: { ...party, name: null, status: 'deleted' },
    details: { changed: ['displayName'] },
    requestId: 'req-1',
  };

  it('answers names and lists of names as details, nothing else', () => {
    expect(AuditEventsPage.safeParse({ items: [event], nextCursor: null }).success).toBe(true);
    const nested = { ...event, details: { changed: [{ from: 'a', to: 'b' }] } };
    expect(AuditEventsPage.safeParse({ items: [nested], nextCursor: null }).success).toBe(false);
    const counted = { ...event, details: { count: 3 } };
    expect(AuditEventsPage.safeParse({ items: [counted], nextCursor: null }).success).toBe(false);
  });

  it('answers a row with no actor recorded', () => {
    const noActor = { ...event, actor: null };
    expect(AuditEventsPage.safeParse({ items: [noActor], nextCursor: 'x' }).success).toBe(true);
  });
});
