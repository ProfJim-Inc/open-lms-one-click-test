import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  constraintOf,
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';

const { courses, enrolmentRules, enrolments, groups, organisations, orgUnits } = schema;

type NewRule = typeof enrolmentRules.$inferInsert;

let t: OpenTestDb;
let org: string;
let course: string;
let group: string;
let unit: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  course = await seedCourse(t.db, org);
  group = await seedGroup(t.db, org);
  unit = await seedUnit(t.db, org);
});

afterAll(async () => {
  await t.close();
});

const addRule = (values: Partial<NewRule>) =>
  t.db
    .insert(enrolmentRules)
    .values({ organisationId: org, courseId: course, ...values } as NewRule)
    .returning();

const rulesOf = (courseId: string) =>
  t.db.select().from(enrolmentRules).where(eq(enrolmentRules.courseId, courseId));

describe('enrolment_rules', () => {
  it('holds a rule of each kind', async () => {
    const own = await seedCourse(t.db, org);
    await addRule({ courseId: own, kind: 'group', groupId: group });
    await addRule({ courseId: own, kind: 'unit', orgUnitId: unit, includeDescendants: true });
    await addRule({ courseId: own, kind: 'organisation' });

    const kinds = (await rulesOf(own)).map((rule) => rule.kind).sort();
    expect(kinds).toEqual(['group', 'organisation', 'unit']);
  });

  it('refuses a kind it does not know', async () => {
    expect(await constraintOf(addRule({ kind: 'everyone' as NewRule['kind'] }))).toBe(
      'enrolment_rules_kind_known',
    );
  });

  it.each<[string, Partial<NewRule>]>([
    ['a group rule without a group', { kind: 'group' }],
    ['a unit rule without a unit', { kind: 'unit' }],
    ['a group rule that also names a unit', { kind: 'group', groupId: 'g', orgUnitId: 'u' }],
    ['a unit rule that also names a group', { kind: 'unit', groupId: 'g', orgUnitId: 'u' }],
    ['an organisation rule that names a group', { kind: 'organisation', groupId: 'g' }],
    ['an organisation rule that names a unit', { kind: 'organisation', orgUnitId: 'u' }],
  ])('refuses %s', async (_what, values) => {
    const named = {
      ...values,
      ...(values.groupId ? { groupId: group } : {}),
      ...(values.orgUnitId ? { orgUnitId: unit } : {}),
    };
    expect(await constraintOf(addRule(named))).toBe('enrolment_rules_target_fits_kind');
  });

  it.each<[string, Partial<NewRule>]>([
    ['a group rule', { kind: 'group', groupId: 'g' }],
    ['an organisation rule', { kind: 'organisation' }],
  ])('refuses "with the units below" on %s', async (_what, values) => {
    const named = { ...values, ...(values.groupId ? { groupId: group } : {}) };
    expect(await constraintOf(addRule({ ...named, includeDescendants: true }))).toBe(
      'enrolment_rules_descendants_only_of_unit',
    );
  });

  it('refuses the same rule twice on one course', async () => {
    const own = await seedCourse(t.db, org);
    const twice = async (values: Partial<NewRule>) => {
      await addRule({ courseId: own, ...values });
      return constraintOf(addRule({ courseId: own, ...values }));
    };

    expect(await twice({ kind: 'group', groupId: group })).toBe('enrolment_rules_one_per_target');
    expect(await twice({ kind: 'unit', orgUnitId: unit })).toBe('enrolment_rules_one_per_target');
    expect(await twice({ kind: 'organisation' })).toBe('enrolment_rules_one_per_target');
  });

  it('lets a unit carry the rule with and the rule without the units below', async () => {
    const own = await seedCourse(t.db, org);
    await addRule({ courseId: own, kind: 'unit', orgUnitId: unit, includeDescendants: false });
    await addRule({ courseId: own, kind: 'unit', orgUnitId: unit, includeDescendants: true });

    expect(await rulesOf(own)).toHaveLength(2);
  });

  it('lets one group be the target on two courses', async () => {
    const first = await seedCourse(t.db, org);
    const second = await seedCourse(t.db, org);
    await addRule({ courseId: first, kind: 'group', groupId: group });
    await addRule({ courseId: second, kind: 'group', groupId: group });

    expect(await rulesOf(second)).toHaveLength(1);
  });

  describe('across organisations', () => {
    let other: string;

    beforeAll(async () => {
      other = await seedOrganisation(t.db);
    });

    it('refuses a course of another organisation', async () => {
      const theirs = await seedCourse(t.db, other);
      expect(await constraintOf(addRule({ courseId: theirs, kind: 'organisation' }))).toBe(
        'enrolment_rules_course_organisation_fk',
      );
    });

    it('refuses a group of another organisation', async () => {
      const theirs = await seedGroup(t.db, other);
      expect(await constraintOf(addRule({ kind: 'group', groupId: theirs }))).toBe(
        'enrolment_rules_group_organisation_fk',
      );
    });

    it('refuses a unit of another organisation', async () => {
      const theirs = await seedUnit(t.db, other);
      expect(await constraintOf(addRule({ kind: 'unit', orgUnitId: theirs }))).toBe(
        'enrolment_rules_unit_organisation_fk',
      );
    });
  });

  describe('when what it points at is deleted', () => {
    it('goes with its course', async () => {
      const own = await seedCourse(t.db, org);
      await addRule({ courseId: own, kind: 'organisation' });

      await t.db.delete(courses).where(eq(courses.id, own));

      expect(await rulesOf(own)).toHaveLength(0);
    });

    it('keeps its group from being deleted', async () => {
      const own = await seedGroup(t.db, org);
      await addRule({ kind: 'group', groupId: own });

      const deleting = t.db.delete(groups).where(eq(groups.id, own));

      expect(await sqlStateOf(deleting)).toBe(SQLSTATE.foreignKey);
    });

    it('goes with its unit', async () => {
      const own = await seedCourse(t.db, org);
      const leaving = await seedUnit(t.db, org);
      await addRule({ courseId: own, kind: 'unit', orgUnitId: leaving });

      await t.db.delete(orgUnits).where(eq(orgUnits.id, leaving));

      expect(await rulesOf(own)).toHaveLength(0);
    });

    it('goes with its organisation, group rules included', async () => {
      const leaving = await seedOrganisation(t.db);
      const theirCourse = await seedCourse(t.db, leaving);
      const theirGroup = await seedGroup(t.db, leaving);
      await t.db.insert(enrolmentRules).values({
        organisationId: leaving,
        courseId: theirCourse,
        kind: 'group',
        groupId: theirGroup,
      });

      await t.db.delete(organisations).where(eq(organisations.id, leaving));

      expect(await rulesOf(theirCourse)).toHaveLength(0);
    });
  });
});

describe('enrolments.by_hand', () => {
  it('is true for a row whose writer says nothing about it', async () => {
    const person = await seedPerson(t.db, org);
    const [row] = await t.db
      .insert(enrolments)
      .values({ organisationId: org, userId: person, courseId: course })
      .returning();

    expect(row.byHand).toBe(true);
  });

  it('cannot be empty', async () => {
    const person = await seedPerson(t.db, org);
    const writing = t.db.execute(
      sql`insert into enrolments (organisation_id, user_id, course_id, by_hand)
          values (${org}, ${person}, ${course}, null)`,
    );

    expect(await sqlStateOf(writing)).toBe('23502');
  });
});
