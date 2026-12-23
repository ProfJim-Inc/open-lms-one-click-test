import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  joinGroup,
  joinUnit,
  leaveGroup,
  rowPlaces,
  rulesVersion,
  seedRule,
  standing,
  withoutTriggers,
  withStatus,
} from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import { pageOf } from '../../__tests__/audit-log.js';
import { enrol } from '../../courses/index.js';
import { deleteGroup, deleteScimGroup } from '../../groups/index.js';
import * as schema from '../../schema.js';
import {
  createEnrolmentRule,
  deleteEnrolmentRule,
  dryRunEnrolmentRule,
  listEnrolmentRules,
  type RuleKey,
  type RuleRecord,
  type RuleTarget,
} from '../index.js';

const { auditEvents, enrolmentRules, groups, orgUnits } = schema;

const UNKNOWN = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const EVERYONE: RuleTarget = { kind: 'organisation' };

let t: OpenTestDb;
let org: string;
let other: string;
let course: string;
let actor: AuditActor;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
  course = await seedCourse(t.db, org);
  actor = { id: crypto.randomUUID(), organisationId: org, requestId: 'req-rules' };
});

const person = (status: 'invited' | 'active' | 'deactivated' = 'active') =>
  seedPerson(t.db, org, withStatus(status));
const inGroup = async (groupId: string, status?: 'invited' | 'active' | 'deactivated') => {
  const userId = await person(status);
  await joinGroup(t.db, { organisationId: org, userId }, groupId);
  return userId;
};
const inUnit = async (orgUnitId: string) => {
  const userId = await person();
  await joinUnit(t.db, { organisationId: org, userId }, orgUnitId);
  return userId;
};
const groupTarget = (groupId: string): RuleTarget => ({ kind: 'group', groupId });
const unitTarget = (orgUnitId: string, includeDescendants = false): RuleTarget => ({
  kind: 'unit',
  orgUnitId,
  includeDescendants,
});
const create = (target: RuleTarget, courseId = course) =>
  createEnrolmentRule(t.db, actor, { courseId, target });
const drop = (ruleId: string, courseId = course) =>
  deleteEnrolmentRule(t.db, actor, { courseId, ruleId });
const recorded = () =>
  t.db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, org))
    .orderBy(asc(auditEvents.createdAt));
const ruleCount = async (courseId = course) =>
  (await t.db.select().from(enrolmentRules).where(eq(enrolmentRules.courseId, courseId))).length;
const sorted = (...ids: string[]) => [...ids].sort();

async function named(table: 'group' | 'unit', id: string): Promise<string> {
  const [row] =
    table === 'group'
      ? await t.db.select().from(groups).where(eq(groups.id, id))
      : await t.db.select().from(orgUnits).where(eq(orgUnits.id, id));
  return row.name;
}

describe('creating a rule', () => {
  it('saves a group rule, answers it with the group name, and enrols the group', async () => {
    const group = await seedGroup(t.db, org);
    const member = await inGroup(group);

    const result = await create(groupTarget(group));

    expect(result).toMatchObject({
      status: 'created',
      rule: {
        courseId: course,
        target: { kind: 'group', groupId: group, name: await named('group', group) },
      },
    });
    expect(await standing(t.db, course)).toEqual([member]);
  });

  it('saves a unit rule with the unit name and whether the units below count', async () => {
    const top = await seedUnit(t.db, org, { kind: 'division' });
    const below = await inUnit(await seedUnit(t.db, org, { parentId: top }));

    const result = await create(unitTarget(top, true));

    expect(result).toMatchObject({
      status: 'created',
      rule: {
        target: {
          kind: 'unit',
          orgUnitId: top,
          name: await named('unit', top),
          includeDescendants: true,
        },
      },
    });
    expect(await standing(t.db, course)).toEqual([below]);
  });

  it('saves a rule for everyone', async () => {
    const someone = await person();

    expect(await create(EVERYONE)).toMatchObject({
      status: 'created',
      rule: { target: { kind: 'organisation' } },
    });
    expect(await standing(t.db, course)).toEqual([someone]);
  });

  it('answers the rule that is there when the same one is asked for again', async () => {
    const group = await seedGroup(t.db, org);
    const first = await create(groupTarget(group));

    const again = await create(groupTarget(group));

    expect(again).toEqual({ ...first, status: 'exists' });
    expect(await ruleCount()).toBe(1);
  });

  it('keeps the rule with and the rule without the units below apart', async () => {
    const unit = await seedUnit(t.db, org);

    expect(await create(unitTarget(unit, false))).toMatchObject({ status: 'created' });
    expect(await create(unitTarget(unit, true))).toMatchObject({ status: 'created' });
    expect(await ruleCount()).toBe(2);
  });

  it.each<[string, () => Promise<{ courseId?: string; target: RuleTarget }>, string]>([
    [
      'a course that does not exist',
      () => Promise.resolve({ courseId: UNKNOWN, target: EVERYONE }),
      'course_not_found',
    ],
    [
      'a course of another organisation',
      async () => ({ courseId: await seedCourse(t.db, other), target: EVERYONE }),
      'course_not_found',
    ],
    [
      'a group that does not exist',
      () => Promise.resolve({ target: groupTarget(UNKNOWN) }),
      'target_not_found',
    ],
    [
      'a group of another organisation',
      async () => ({ target: groupTarget(await seedGroup(t.db, other)) }),
      'target_not_found',
    ],
    [
      'a unit that does not exist',
      () => Promise.resolve({ target: unitTarget(UNKNOWN) }),
      'target_not_found',
    ],
    [
      'a unit of another organisation',
      async () => ({ target: unitTarget(await seedUnit(t.db, other), true) }),
      'target_not_found',
    ],
  ])('refuses %s and saves nothing', async (_what, given, status) => {
    const { courseId = course, target } = await given();

    expect(await create(target, courseId)).toEqual({ status });
    expect(await t.db.select().from(enrolmentRules)).not.toContainEqual(
      expect.objectContaining({ organisationId: org }),
    );
  });
});

describe('listing the rules of a course', () => {
  const list = (limit: number, after?: RuleKey, courseId = course) =>
    listEnrolmentRules(t.db, { organisationId: org, courseId, limit, after });

  async function everyPage(limit: number): Promise<RuleRecord[][]> {
    const pages: RuleRecord[][] = [];
    let after: RuleKey | undefined;
    do {
      const page = await list(limit, after);
      pages.push(page?.items ?? []);
      after = page?.next ?? undefined;
    } while (after);
    return pages;
  }

  it('has none on a course without rules', async () => {
    expect(await list(10)).toEqual({ items: [], next: null });
  });

  it('gives the oldest first, each with what it targets', async () => {
    const group = await seedGroup(t.db, org);
    const unit = await seedUnit(t.db, org);
    const first = await create(groupTarget(group));
    const second = await create(unitTarget(unit, true));
    const third = await create(EVERYONE);

    const page = await list(10);

    expect(page?.items).toEqual(
      [first, second, third].map((result) => ('rule' in result ? result.rule : undefined)),
    );
    expect(page?.next).toBeNull();
  });

  it('walks every rule once, page after page, also when several were made at one moment', async () => {
    const made: string[] = [];
    for (let n = 0; n < 5; n += 1) {
      made.push(await seedRule(t.db, org, course, groupTarget(await seedGroup(t.db, org))));
    }
    await t.db
      .update(enrolmentRules)
      .set({ createdAt: new Date('2026-01-01T00:00:00Z') })
      .where(eq(enrolmentRules.courseId, course));

    const pages = await everyPage(2);

    expect(pages.map((page) => page.length)).toEqual([2, 2, 1]);
    expect(pages.flat().map((rule) => rule.id)).toEqual(sorted(...made));
  });

  it('leaves out the rules of another course', async () => {
    await seedRule(t.db, org, await seedCourse(t.db, org), EVERYONE);

    expect((await list(10))?.items).toEqual([]);
  });

  it('finds no course of another organisation', async () => {
    const theirs = await seedCourse(t.db, other);
    await seedRule(t.db, other, theirs, EVERYONE);

    expect(await list(10, undefined, theirs)).toBeUndefined();
    expect(await list(10, undefined, UNKNOWN)).toBeUndefined();
  });
});

describe('deleting a rule', () => {
  it('takes the course from the people only that rule covered', async () => {
    const group = await seedGroup(t.db, org);
    const onlyRule = await inGroup(group);
    const alsoByHand = await inGroup(group);
    await enrol(t.db, { organisationId: org, courseId: course, userId: alsoByHand });
    const ruleId = await seedRule(t.db, org, course, groupTarget(group));

    expect(await drop(ruleId)).toBe('deleted');

    expect(await ruleCount()).toBe(0);
    expect(await standing(t.db, course)).toEqual([alsoByHand]);
    expect(await standing(t.db, course)).not.toContain(onlyRule);
  });

  it('finds no rule that does not exist, and none under another course', async () => {
    const ruleId = await seedRule(t.db, org, course, EVERYONE);
    const elsewhere = await seedCourse(t.db, org);

    expect(await drop(UNKNOWN)).toBe('not_found');
    expect(await drop(ruleId, elsewhere)).toBe('not_found');
    expect(await ruleCount()).toBe(1);
  });

  it('finds no rule of another organisation, and leaves it', async () => {
    const theirs = await seedCourse(t.db, other);
    const ruleId = await seedRule(t.db, other, theirs, EVERYONE);

    expect(await drop(ruleId, theirs)).toBe('not_found');
    expect(await ruleCount(theirs)).toBe(1);
  });
});

describe('the audit log', () => {
  it('records a rule made and deleted against its course, with who, the rule and its kind', async () => {
    const result = await create(groupTarget(await seedGroup(t.db, org)));
    const ruleId = 'rule' in result ? result.rule.id : '';
    await drop(ruleId);

    const by = { actorType: 'person', actorId: actor.id, requestId: 'req-rules' };
    const about = { targetType: 'course', targetId: course, details: { ruleId, kind: 'group' } };
    expect(await recorded()).toMatchObject([
      { action: 'enrolment_rule.created', ...by, ...about },
      { action: 'enrolment_rule.deleted', ...by, ...about },
    ]);
  });

  it('records nothing for a rule that was there already, or that is not there to delete', async () => {
    await create(EVERYONE);
    await create(EVERYONE);
    await drop(UNKNOWN);
    await create(groupTarget(UNKNOWN));

    expect((await recorded()).map((event) => event.action)).toEqual(['enrolment_rule.created']);
  });

  it('makes and deletes no rule whose record cannot be written', async () => {
    const result = await create(EVERYONE);
    const ruleId = 'rule' in result ? result.rule.id : '';
    const group = await seedGroup(t.db, org);
    const unrecordable: AuditActor = { ...actor, id: 'not an id' };

    const target = groupTarget(group);
    await expect(
      createEnrolmentRule(t.db, unrecordable, { courseId: course, target }),
    ).rejects.toThrow();
    await expect(
      deleteEnrolmentRule(t.db, unrecordable, { courseId: course, ruleId }),
    ).rejects.toThrow();

    const kept = await t.db
      .select()
      .from(enrolmentRules)
      .where(eq(enrolmentRules.courseId, course));
    expect(kept.map((rule) => rule.id)).toEqual([ruleId]);
  });

  it('names the course a rule was made on, also once the rule is gone', async () => {
    const result = await create(EVERYONE);
    await drop('rule' in result ? result.rule.id : '');
    const [{ title }] = await t.db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, course));

    const { events } = await pageOf(t.db, org, { subject: { type: 'course', id: course } });

    expect(events.map((event) => event.subject)).toEqual([
      { type: 'course', id: course, name: title, status: 'active' },
      { type: 'course', id: course, name: title, status: 'active' },
    ]);
  });
});

describe('deleting a group a rule uses', () => {
  it('is refused to a directory sync too, which loses no member or enrolment', async () => {
    const [{ id: group }] = await t.db
      .insert(groups)
      .values({ organisationId: org, name: 'Synced', source: 'scim' })
      .returning();
    const member = await inGroup(group);
    await create(groupTarget(group));
    const token = {
      type: 'scim_token',
      id: UNKNOWN,
      organisationId: org,
      requestId: null,
    } as const;

    await expect(deleteScimGroup(t.db, token, group)).rejects.toMatchObject({ reason: 'in_use' });

    expect(await standing(t.db, course)).toEqual([member]);
    expect(await named('group', group)).toBe('Synced');
  });

  it('is refused, and no membership, enrolment or rule is lost', async () => {
    const group = await seedGroup(t.db, org);
    const member = await inGroup(group);
    await create(groupTarget(group));

    expect(await deleteGroup(t.db, org, group)).toBe('in_use');

    expect(await standing(t.db, course)).toEqual([member]);
    expect(await ruleCount()).toBe(1);
  });
});

describe('a dry run', () => {
  const dry = (target: RuleTarget, courseId = course) =>
    dryRunEnrolmentRule(t.db, { organisationId: org, courseId, target });

  async function agrees(target: RuleTarget): Promise<void> {
    const before = await standing(t.db, course);
    const counted = await dry(target);
    await create(target);
    const after = await standing(t.db, course);
    expect(counted).toEqual({
      status: 'counted',
      people: expect.any(Number) as number,
      alreadyEnrolled: expect.any(Number) as number,
    });
    if (counted.status === 'counted') {
      expect(counted.people - counted.alreadyEnrolled).toBe(after.length - before.length);
    }
  }

  it('counts the people of a group who are not deactivated, and those enrolled already', async () => {
    const group = await seedGroup(t.db, org);
    await inGroup(group);
    await inGroup(group, 'invited');
    await inGroup(group, 'deactivated');
    const enrolled = await inGroup(group);
    await enrol(t.db, { organisationId: org, courseId: course, userId: enrolled });
    await person();

    expect(await dry(groupTarget(group))).toEqual({
      status: 'counted',
      people: 3,
      alreadyEnrolled: 1,
    });
  });

  it('counts a person once, whoever put them in the group and however many units they sit in', async () => {
    const group = await seedGroup(t.db, org);
    const twice = await inGroup(group);
    await joinGroup(t.db, { organisationId: org, userId: twice }, group, 'directory');
    const top = await seedUnit(t.db, org, { kind: 'division' });
    const leaf = await seedUnit(t.db, org, { parentId: top });
    await joinUnit(t.db, { organisationId: org, userId: twice }, top);
    await joinUnit(t.db, { organisationId: org, userId: twice }, leaf);

    expect(await dry(groupTarget(group))).toMatchObject({ people: 1 });
    expect(await dry(unitTarget(top, true))).toMatchObject({ people: 1 });
  });

  it('counts a unit alone, or with the units below it', async () => {
    const top = await seedUnit(t.db, org, { kind: 'division' });
    const leaf = await seedUnit(t.db, org, { parentId: top });
    await inUnit(top);
    await inUnit(leaf);
    await inUnit(leaf);

    expect(await dry(unitTarget(top, false))).toMatchObject({ people: 1 });
    expect(await dry(unitTarget(top, true))).toMatchObject({ people: 3 });
    expect(await dry(unitTarget(leaf, true))).toMatchObject({ people: 2 });
  });

  it('does not count as enrolled a person whose enrolment was removed', async () => {
    const group = await seedGroup(t.db, org);
    const back = await inGroup(group);
    const first = await seedRule(t.db, org, course, groupTarget(group));
    await leaveGroup(t.db, back, group);
    await t.db.delete(enrolmentRules).where(eq(enrolmentRules.id, first));
    await withoutTriggers(t.db, () =>
      joinGroup(t.db, { organisationId: org, userId: back }, group),
    );

    expect(await dry(groupTarget(group))).toEqual({
      status: 'counted',
      people: 1,
      alreadyEnrolled: 0,
    });
  });

  it.each<[string, () => Promise<RuleTarget>]>([
    [
      'a group',
      async () => {
        const group = await seedGroup(t.db, org);
        await inGroup(group);
        await inGroup(group, 'deactivated');
        await enrol(t.db, { organisationId: org, courseId: course, userId: await inGroup(group) });
        return groupTarget(group);
      },
    ],
    [
      'a unit alone',
      async () => {
        const top = await seedUnit(t.db, org, { kind: 'division' });
        await inUnit(top);
        await inUnit(await seedUnit(t.db, org, { parentId: top }));
        return unitTarget(top, false);
      },
    ],
    [
      'a unit with the units below',
      async () => {
        const top = await seedUnit(t.db, org, { kind: 'division' });
        const leaf = await seedUnit(t.db, org, { parentId: top });
        const twice = await inUnit(top);
        await joinUnit(t.db, { organisationId: org, userId: twice }, leaf);
        await inUnit(leaf);
        return unitTarget(top, true);
      },
    ],
    [
      'everyone',
      async () => {
        await person();
        await person('invited');
        await person('deactivated');
        await enrol(t.db, { organisationId: org, courseId: course, userId: await person() });
        return EVERYONE;
      },
    ],
  ])('says for %s what saving the rule then does', async (_what, given) => {
    await agrees(await given());
  });

  it('writes nothing and takes no lock', async () => {
    const group = await seedGroup(t.db, org);
    await inGroup(group);
    await enrol(t.db, { organisationId: org, courseId: course, userId: await person() });
    const places = await rowPlaces(t.db, org);
    const version = await rulesVersion(t.db, org);

    await dry(groupTarget(group));

    expect(await ruleCount()).toBe(0);
    expect(await rowPlaces(t.db, org)).toEqual(places);
    expect(await rulesVersion(t.db, org)).toBe(version);
  });

  it.each<[string, () => Promise<{ courseId?: string; target: RuleTarget }>, string]>([
    [
      'a course of another organisation',
      async () => ({ courseId: await seedCourse(t.db, other), target: EVERYONE }),
      'course_not_found',
    ],
    [
      'a group of another organisation',
      async () => ({ target: groupTarget(await seedGroup(t.db, other)) }),
      'target_not_found',
    ],
    [
      'a unit of another organisation',
      async () => ({ target: unitTarget(await seedUnit(t.db, other), true) }),
      'target_not_found',
    ],
    [
      'a group that does not exist',
      () => Promise.resolve({ target: groupTarget(UNKNOWN) }),
      'target_not_found',
    ],
  ])('counts nothing for %s', async (_what, given, status) => {
    const { courseId = course, target } = await given();

    expect(await dry(target, courseId)).toEqual({ status });
  });
});
