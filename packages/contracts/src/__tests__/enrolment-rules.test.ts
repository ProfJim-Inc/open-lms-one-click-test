import { describe, expect, it } from 'vitest';
import {
  CourseRulesParams,
  ENROLMENT_RULE_KINDS,
  EnrolmentRule,
  EnrolmentRuleDryRun,
  EnrolmentRuleParams,
  EnrolmentRuleSaved,
  EnrolmentRulesPage,
  EnrolmentRulesQuery,
  NewEnrolmentRuleBody,
} from '../enrolment-rules.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const OTHER = '11111111-1111-1111-1111-111111111111';
const NOW = '2026-12-21T10:00:00.000Z';

const target = (value: unknown) => NewEnrolmentRuleBody.safeParse({ target: value });

describe('the kinds of rule', () => {
  it('are a group, a unit and the organisation', () => {
    expect(ENROLMENT_RULE_KINDS).toEqual(['group', 'unit', 'organisation']);
  });
});

describe('the target of a new rule', () => {
  it.each([
    ['a group', { kind: 'group', groupId: ID }],
    ['a unit alone', { kind: 'unit', orgUnitId: ID, includeDescendants: false }],
    ['a unit with the units below', { kind: 'unit', orgUnitId: ID, includeDescendants: true }],
    ['the organisation', { kind: 'organisation' }],
  ])('can be %s', (_what, value) => {
    expect(target(value)).toEqual({ success: true, data: { target: value } });
  });

  it.each([
    ['no target', undefined],
    ['a kind that does not exist', { kind: 'everyone' }],
    ['a group without its id', { kind: 'group' }],
    ['a group id that is not an id', { kind: 'group', groupId: 'sales' }],
    ['a unit without its id', { kind: 'unit', includeDescendants: true }],
    ['a unit that does not say whether the units below count', { kind: 'unit', orgUnitId: ID }],
    [
      'a unit whose answer is not yes or no',
      { kind: 'unit', orgUnitId: ID, includeDescendants: 1 },
    ],
    ['a group that also names a unit', { kind: 'group', groupId: ID, orgUnitId: OTHER }],
    ['a group with the units below', { kind: 'group', groupId: ID, includeDescendants: true }],
    ['the organisation with an id', { kind: 'organisation', organisationId: ID }],
  ])('cannot be %s', (_what, value) => {
    expect(target(value).success).toBe(false);
  });

  it('is the only thing the body may hold', () => {
    const body = { target: { kind: 'organisation' }, courseId: ID };
    expect(NewEnrolmentRuleBody.safeParse(body).success).toBe(false);
  });
});

describe('the ids in a path', () => {
  it('must be ids', () => {
    expect(CourseRulesParams.safeParse({ courseId: ID }).success).toBe(true);
    expect(CourseRulesParams.safeParse({ courseId: 'intro' }).success).toBe(false);
    expect(EnrolmentRuleParams.safeParse({ courseId: ID, ruleId: OTHER }).success).toBe(true);
    expect(EnrolmentRuleParams.safeParse({ courseId: ID, ruleId: '1' }).success).toBe(false);
  });
});

describe('the list query', () => {
  it('asks for 25 rules when no limit is given', () => {
    expect(EnrolmentRulesQuery.parse({})).toEqual({ limit: 25 });
  });

  it.each([
    ['1', true],
    ['100', true],
    ['0', false],
    ['101', false],
    ['ten', false],
  ])('takes a limit of %s: %s', (limit, ok) => {
    expect(EnrolmentRulesQuery.safeParse({ limit }).success).toBe(ok);
  });

  it('refuses a cursor longer than 2048 characters', () => {
    expect(EnrolmentRulesQuery.safeParse({ cursor: 'a'.repeat(2048) }).success).toBe(true);
    expect(EnrolmentRulesQuery.safeParse({ cursor: 'a'.repeat(2049) }).success).toBe(false);
  });
});

describe('a rule as it is answered', () => {
  const rule = (ruleTarget: unknown) => ({
    id: ID,
    courseId: OTHER,
    target: ruleTarget,
    createdAt: NOW,
  });

  it.each([
    ['a group with its name', { kind: 'group', groupId: ID, name: 'Sales' }],
    [
      'a unit with its name',
      { kind: 'unit', orgUnitId: ID, name: 'North', includeDescendants: true },
    ],
    ['the organisation', { kind: 'organisation' }],
  ])('names %s', (_what, ruleTarget) => {
    expect(EnrolmentRule.parse(rule(ruleTarget))).toEqual(rule(ruleTarget));
  });

  it('must say what a group or unit is called', () => {
    expect(EnrolmentRule.safeParse(rule({ kind: 'group', groupId: ID })).success).toBe(false);
  });

  it('says, when saved, whether it was made now', () => {
    const saved = { ...rule({ kind: 'organisation' }), created: false };
    expect(EnrolmentRuleSaved.parse(saved)).toEqual(saved);
    expect(EnrolmentRuleSaved.safeParse(rule({ kind: 'organisation' })).success).toBe(false);
  });

  it('comes in pages', () => {
    const page = { items: [rule({ kind: 'organisation' })], nextCursor: null };
    expect(EnrolmentRulesPage.parse(page)).toEqual(page);
  });
});

describe('the counts of a dry run', () => {
  it('are whole and not below zero', () => {
    const counts = { people: 12, alreadyEnrolled: 2, wouldEnrol: 10 };
    expect(EnrolmentRuleDryRun.parse(counts)).toEqual(counts);
    expect(EnrolmentRuleDryRun.safeParse({ ...counts, wouldEnrol: -1 }).success).toBe(false);
    expect(EnrolmentRuleDryRun.safeParse({ ...counts, people: 1.5 }).success).toBe(false);
  });
});
