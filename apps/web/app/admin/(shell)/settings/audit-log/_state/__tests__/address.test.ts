import { AuditEventsQuery } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { ACTION_GROUPS } from '../../_copy/actions';
import {
  AUDIT_PATH,
  auditHref,
  hasFilters,
  NO_FILTERS,
  parseAuditState,
  toApiQuery,
  withFilters,
  type AuditState,
} from '../address';

const ID = '11111111-1111-4111-8111-111111111101';
const FROM = '2026-12-01T00:00:00.000Z';
const TO = '2026-12-02T00:00:00.000Z';
const state = (changes: Partial<AuditState> = {}): AuditState => ({ ...NO_FILTERS, ...changes });
const FULL = state({ group: 'roles', who: ID, about: ID, from: FROM, to: TO, after: 'c1' });
const asked = (from: AuditState) => {
  const params = new URLSearchParams(toApiQuery(from));
  return Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
};

describe('the address of the log', () => {
  it('shows everything when nothing is asked', () => {
    expect(parseAuditState({})).toEqual(NO_FILTERS);
    expect(auditHref(NO_FILTERS)).toBe(AUDIT_PATH);
  });

  it('reads back what it wrote', () => {
    const params = Object.fromEntries(new URL(auditHref(FULL), 'http://page').searchParams);
    expect(parseAuditState(params)).toEqual(FULL);
  });

  it.each([
    { group: 'nothing' },
    { who: 'maria' },
    { about: 'directory' },
    { from: 'yesterday' },
    { after: '' },
    { from: TO, to: FROM },
  ])('drops what the API would refuse: %j', (params) => {
    expect(parseAuditState(params)).toEqual(NO_FILTERS);
  });

  it('starts at the first page after a filter, and knows when one is set', () => {
    expect(withFilters(FULL, { group: null })).toEqual({ ...FULL, group: null, after: null });
    expect(hasFilters(state({ after: 'c1' }))).toBe(false);
    expect(hasFilters(state({ who: 'directory' }))).toBe(true);
  });
});

describe('what the API is asked', () => {
  it('sends every filter in the shape the contract takes', () => {
    const query = asked(FULL);
    expect(query).toEqual({
      actorId: [ID],
      subjectType: ['person'],
      subjectId: [ID],
      action: [...ACTION_GROUPS.roles],
      from: [FROM],
      to: [TO],
      cursor: ['c1'],
      limit: ['50'],
    });
    const flat = Object.entries(query).map(([key, all]) => [key, key === 'action' ? all : all[0]]);
    expect(AuditEventsQuery.safeParse(Object.fromEntries(flat)).success).toBe(true);
  });

  it('asks for the directory sync by what it is, not by one connection', () => {
    expect(asked(state({ who: 'directory' }))).toEqual({
      actorType: ['scim_token'],
      limit: ['50'],
    });
  });
});
