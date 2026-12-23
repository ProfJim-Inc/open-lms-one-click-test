import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  Enrolment,
  EnrolmentRuleDryRun,
  EnrolmentRuleSaved,
  EnrolmentRulesPage,
  ErrorBody,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedPerson, seedUnit, stored } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const { auditEvents, enrolmentRules, groupMembers, groups, orgUnitMembers, roleAssignments } =
  schema;

const UNKNOWN = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const EVERYONE = { kind: 'organisation' };

let w: World;
let admin: Actor;
let course: string;
let names = 0;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
});

afterAll(async () => {
  await w.close();
});

beforeEach(async () => {
  course = await seedCourse(w.db, w.org);
});

const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;
const rulesPath = (courseId = course) => `/courses/${courseId}/enrolment-rules`;
const rulePath = (ruleId: string, courseId = course) => `${rulesPath(courseId)}/${ruleId}`;
const dryRunPath = (courseId = course) => `${rulesPath(courseId)}/dry-run`;
const save = (target: object, courseId = course) =>
  admin.call('post', rulesPath(courseId), { target });
const dryRun = (target: object, courseId = course) =>
  admin.call('post', dryRunPath(courseId), { target });

async function group(organisationId = w.org): Promise<{ id: string; name: string }> {
  names += 1;
  const [made] = await w.db
    .insert(groups)
    .values({ organisationId, name: `Group ${names}` })
    .returning();
  return made;
}

async function memberOf(groupId: string, userId?: string): Promise<string> {
  const id = userId ?? (await seedPerson(w.db, w.org, { status: 'active' }));
  await w.db.insert(groupMembers).values({ organisationId: w.org, groupId, userId: id });
  return id;
}

async function inUnit(orgUnitId: string): Promise<string> {
  const userId = await seedPerson(w.db, w.org, { status: 'active' });
  await w.db.insert(orgUnitMembers).values({ organisationId: w.org, orgUnitId, userId });
  return userId;
}

const groupTarget = (groupId: string) => ({ kind: 'group', groupId });
const unitTarget = (orgUnitId: string, includeDescendants: boolean) => ({
  kind: 'unit',
  orgUnitId,
  includeDescendants,
});
const rulesOf = (courseId = course) =>
  w.db.select().from(enrolmentRules).where(eq(enrolmentRules.courseId, courseId));
const holds = async (userId: string, courseId = course) =>
  (await stored.enrolmentsOf(w.db, userId)).some(
    (enrolment) => enrolment.courseId === courseId && enrolment.removedAt === null,
  );

describe('POST /courses/:courseId/enrolment-rules', () => {
  it('records who made and who deleted a rule, with the request', async () => {
    const made = await save(EVERYONE);
    const ruleId = EnrolmentRuleSaved.parse(made.body).id;
    const gone = await admin.call('delete', rulePath(ruleId));

    const events = await w.db.select().from(auditEvents).where(eq(auditEvents.targetId, course));

    const by = { actorId: admin.id, details: { ruleId, kind: 'organisation' } };
    const from = (res: { headers: Record<string, unknown> }) => res.headers['x-request-id'];
    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'enrolment_rule.created',
          requestId: from(made),
          ...by,
        }),
        expect.objectContaining({
          action: 'enrolment_rule.deleted',
          requestId: from(gone),
          ...by,
        }),
      ]),
    );
  });

  it('saves a rule for a group, names the group, and enrols its members', async () => {
    const sales = await group();
    const member = await memberOf(sales.id);
    const outsider = await seedPerson(w.db, w.org, { status: 'active' });

    const res = await save(groupTarget(sales.id));

    expect(res.status).toBe(201);
    expect(EnrolmentRuleSaved.parse(res.body)).toMatchObject({
      courseId: course,
      created: true,
      target: { kind: 'group', groupId: sales.id, name: sales.name },
    });
    expect(await holds(member)).toBe(true);
    expect(await holds(outsider)).toBe(false);
  });

  it('answers the same rule with 200 when asked again, and makes no second one', async () => {
    const sales = await group();
    const first = await save(groupTarget(sales.id));

    const again = await save(groupTarget(sales.id));

    expect(again.status).toBe(200);
    expect(again.body).toEqual({ ...first.body, created: false });
    expect(await rulesOf()).toHaveLength(1);
  });

  it('saves a rule for a unit and the units below it', async () => {
    const top = await seedUnit(w.db, w.org, { kind: 'division', name: 'North' });
    const below = await inUnit(await seedUnit(w.db, w.org, { parentId: top }));

    const res = await save(unitTarget(top, true));

    expect(res.status).toBe(201);
    expect(EnrolmentRuleSaved.parse(res.body).target).toEqual({
      kind: 'unit',
      orgUnitId: top,
      name: 'North',
      includeDescendants: true,
    });
    expect(await holds(below)).toBe(true);
  });

  it('saves a rule for a unit alone, which leaves out the units below it', async () => {
    const top = await seedUnit(w.db, w.org, { kind: 'division' });
    const direct = await inUnit(top);
    const below = await inUnit(await seedUnit(w.db, w.org, { parentId: top }));

    expect((await save(unitTarget(top, false))).status).toBe(201);

    expect(await holds(direct)).toBe(true);
    expect(await holds(below)).toBe(false);
  });

  it('saves a rule for everyone in the organisation, and for nobody outside it', async () => {
    const stranger = await seedPerson(w.db, w.otherOrg, { status: 'active' });

    const res = await save(EVERYONE);

    expect(res.status).toBe(201);
    expect(EnrolmentRuleSaved.parse(res.body).target).toEqual(EVERYONE);
    expect(await holds(admin.id)).toBe(true);
    expect(await holds(stranger)).toBe(false);
  });

  it.each<[string, () => object, string]>([
    ['no target', () => ({}), 'body.target'],
    ['a kind that does not exist', () => ({ target: { kind: 'everyone' } }), 'body.target.kind'],
    [
      'a group id that is not an id',
      () => ({ target: groupTarget('sales') }),
      'body.target.groupId',
    ],
    [
      'a unit that does not say whether the units below count',
      () => ({ target: { kind: 'unit', orgUnitId: UNKNOWN } }),
      'body.target.includeDescendants',
    ],
    ['a key the body does not have', () => ({ target: EVERYONE, courseId: UNKNOWN }), 'body'],
  ])('refuses %s with the field at fault, and saves nothing', async (_what, body, field) => {
    const res = await admin.call('post', rulesPath(), body());

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('validation_failed');
    expect(errorOf(res).details?.map((detail) => detail.path)).toContain(field);
    expect(await rulesOf()).toEqual([]);
  });

  it('refuses a course id that is not an id', async () => {
    const res = await save(EVERYONE, 'intro');

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('validation_failed');
  });

  it.each<[string, () => Promise<{ target: object; courseId?: string }>, string]>([
    [
      'a course nobody has',
      () => Promise.resolve({ target: EVERYONE, courseId: UNKNOWN }),
      'course',
    ],
    [
      'a course of another organisation',
      async () => ({ target: EVERYONE, courseId: await seedCourse(w.db, w.otherOrg) }),
      'course',
    ],
    ['a group nobody has', () => Promise.resolve({ target: groupTarget(UNKNOWN) }), 'group'],
    [
      'a group of another organisation',
      async () => ({ target: groupTarget((await group(w.otherOrg)).id) }),
      'group',
    ],
    ['a unit nobody has', () => Promise.resolve({ target: unitTarget(UNKNOWN, true) }), 'unit'],
    [
      'a unit of another organisation',
      async () => ({ target: unitTarget(await seedUnit(w.db, w.otherOrg), true) }),
      'unit',
    ],
  ])(
    'answers 404 for %s, naming what is missing, and saves nothing',
    async (_what, given, missing) => {
      const { target, courseId = course } = await given();

      const res = await save(target, courseId);

      expect(res.status).toBe(404);
      expect(errorOf(res)).toMatchObject({
        code: 'not_found',
        message: `There is no such ${missing}`,
      });
      expect(await rulesOf(courseId)).toEqual([]);
    },
  );
});

describe('GET /courses/:courseId/enrolment-rules', () => {
  const list = (query = '', courseId = course) =>
    admin.call('get', `${rulesPath(courseId)}${query}`);

  it('answers an empty page for a course without rules', async () => {
    const res = await list();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  it('lists the rules oldest first, each with what it targets', async () => {
    const sales = await group();
    const first = await save(groupTarget(sales.id));
    const second = await save(EVERYONE);

    const res = await list();

    const { created: _first, ...older } = EnrolmentRuleSaved.parse(first.body);
    const { created: _second, ...newer } = EnrolmentRuleSaved.parse(second.body);
    expect(EnrolmentRulesPage.parse(res.body)).toEqual({ items: [older, newer], nextCursor: null });
  });

  it('gives every rule once, page after page', async () => {
    const made: string[] = [];
    for (let n = 0; n < 5; n += 1) {
      const res = await save(groupTarget((await group()).id));
      made.push(EnrolmentRuleSaved.parse(res.body).id);
    }

    const seen: string[] = [];
    const sizes: number[] = [];
    let cursor: string | null = null;
    do {
      const res = await list(`?limit=2${cursor === null ? '' : `&cursor=${cursor}`}`);
      const page = EnrolmentRulesPage.parse(res.body);
      seen.push(...page.items.map((rule) => rule.id));
      sizes.push(page.items.length);
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(sizes).toEqual([2, 2, 1]);
    expect(seen).toEqual(made);
  });

  it.each(['?limit=0', '?limit=101', '?cursor=not-a-cursor', `?cursor=${'a'.repeat(2049)}`])(
    'refuses %s',
    async (query) => {
      const res = await list(query);

      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('validation_failed');
    },
  );

  it('answers 404 for a course of another organisation, with or without rules', async () => {
    const theirs = await seedCourse(w.db, w.otherOrg);
    await w.db
      .insert(enrolmentRules)
      .values({ organisationId: w.otherOrg, courseId: theirs, kind: 'organisation' });

    expect((await list('', theirs)).status).toBe(404);
    expect((await list('', UNKNOWN)).status).toBe(404);
  });
});

describe('DELETE /courses/:courseId/enrolment-rules/:ruleId', () => {
  it('records the rule by one spelling of its id, whatever case the caller sends', async () => {
    const { id } = EnrolmentRuleSaved.parse((await save(EVERYONE)).body);

    await admin.call('delete', rulePath(id.toUpperCase(), course.toUpperCase()));

    const events = await w.db.select().from(auditEvents).where(eq(auditEvents.targetId, course));
    expect(events).toHaveLength(2);
    for (const event of events) {
      expect(event.details).toEqual({ ruleId: id, kind: 'organisation' });
    }
  });

  it('deletes the rule and takes the course from the people only it covered', async () => {
    const sales = await group();
    const onlyRule = await memberOf(sales.id);
    const alsoByHand = await memberOf(sales.id);
    await admin.call('put', `/courses/${course}/enrolments/${alsoByHand}`);
    const { id } = EnrolmentRuleSaved.parse((await save(groupTarget(sales.id))).body);

    const res = await admin.call('delete', rulePath(id));

    expect(res.status).toBe(204);
    expect(await rulesOf()).toEqual([]);
    expect(await holds(onlyRule)).toBe(false);
    expect(await holds(alsoByHand)).toBe(true);
  });

  it('answers 404 for a rule nobody has, and for a rule of another course', async () => {
    const { id } = EnrolmentRuleSaved.parse((await save(EVERYONE)).body);
    const elsewhere = await seedCourse(w.db, w.org);

    expect((await admin.call('delete', rulePath(UNKNOWN))).status).toBe(404);
    expect((await admin.call('delete', rulePath(id, elsewhere))).status).toBe(404);
    expect(await rulesOf()).toHaveLength(1);
  });

  it('answers 404 for a rule of another organisation, and leaves it', async () => {
    const theirs = await seedCourse(w.db, w.otherOrg);
    const [rule] = await w.db
      .insert(enrolmentRules)
      .values({ organisationId: w.otherOrg, courseId: theirs, kind: 'organisation' })
      .returning();

    const res = await admin.call('delete', rulePath(rule.id, theirs));

    expect(res.status).toBe(404);
    expect(await rulesOf(theirs)).toHaveLength(1);
  });
});

describe('POST /courses/:courseId/enrolment-rules/dry-run', () => {
  it('counts who the rule would enrol, and saves and enrols nothing', async () => {
    const sales = await group();
    const fresh = await memberOf(sales.id);
    const enrolled = await memberOf(sales.id);
    await admin.call('put', `/courses/${course}/enrolments/${enrolled}`);
    await memberOf(
      sales.id,
      await seedPerson(w.db, w.org, { status: 'deactivated', deactivatedAt: new Date() }),
    );

    const res = await dryRun(groupTarget(sales.id));

    expect(res.status).toBe(200);
    expect(EnrolmentRuleDryRun.parse(res.body)).toEqual({
      people: 2,
      alreadyEnrolled: 1,
      wouldEnrol: 1,
    });
    expect(await rulesOf()).toEqual([]);
    expect(await holds(fresh)).toBe(false);
  });

  it('says the number that saving the rule then enrols', async () => {
    const top = await seedUnit(w.db, w.org, { kind: 'division' });
    const leaf = await seedUnit(w.db, w.org, { parentId: top });
    const people = [await inUnit(top), await inUnit(leaf), await inUnit(leaf)];
    await admin.call('put', `/courses/${course}/enrolments/${people[0]}`);

    const { wouldEnrol } = EnrolmentRuleDryRun.parse((await dryRun(unitTarget(top, true))).body);
    await save(unitTarget(top, true));

    expect(wouldEnrol).toBe(2);
    for (const userId of people) {
      expect(await holds(userId)).toBe(true);
    }
  });

  it('refuses a body that is not a rule', async () => {
    const res = await dryRun({ kind: 'unit', orgUnitId: UNKNOWN });

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('validation_failed');
  });

  it.each<[string, () => Promise<{ target: object; courseId?: string }>]>([
    [
      'a course of another organisation',
      async () => ({ target: EVERYONE, courseId: await seedCourse(w.db, w.otherOrg) }),
    ],
    [
      'a group of another organisation',
      async () => ({ target: groupTarget((await group(w.otherOrg)).id) }),
    ],
    [
      'a unit of another organisation',
      async () => ({ target: unitTarget(await seedUnit(w.db, w.otherOrg), false) }),
    ],
  ])('answers 404 for %s', async (_what, given) => {
    const { target, courseId = course } = await given();

    const res = await dryRun(target, courseId);

    expect(res.status).toBe(404);
    expect(errorOf(res).code).toBe('not_found');
  });
});

describe('a person who holds a role over one unit only', () => {
  it('may not read, make, try or delete a rule, even on that unit', async () => {
    const unit = await seedUnit(w.db, w.org);
    const manager = await w.actor();
    await w.db
      .insert(roleAssignments)
      .values({ organisationId: w.org, userId: manager.id, orgUnitId: unit, role: 'manager' });
    const { id } = EnrolmentRuleSaved.parse((await save(unitTarget(unit, true))).body);
    const body = { target: unitTarget(unit, true) };

    const answers = [
      await manager.call('get', rulesPath()),
      await manager.call('post', rulesPath(), body),
      await manager.call('post', dryRunPath(), body),
      await manager.call('delete', rulePath(id)),
    ];

    expect(answers.map((res) => res.status)).toEqual([403, 403, 403, 403]);
    expect(await rulesOf()).toHaveLength(1);
  });
});

describe('enrolling and removing by hand while a rule is there', () => {
  const byHand = (userId: string) => `/courses/${course}/enrolments/${userId}`;

  it('says an enrolment made by hand is by hand, and one a rule made is not', async () => {
    const sales = await group();
    const member = await memberOf(sales.id);
    await save(groupTarget(sales.id));
    const byRule = (await stored.enrolmentsOf(w.db, member)).find(
      (enrolment) => enrolment.courseId === course,
    );

    const res = await admin.call('put', byHand(member));

    expect(byRule?.byHand).toBe(false);
    expect(Enrolment.parse(res.body)).toMatchObject({ id: byRule?.id, byHand: true });
  });

  it('refuses with 409 to remove a person only a rule enrols, and leaves them enrolled', async () => {
    const sales = await group();
    const member = await memberOf(sales.id);
    await save(groupTarget(sales.id));

    const res = await admin.call('delete', byHand(member));

    expect(res.status).toBe(409);
    expect(errorOf(res)).toMatchObject({
      code: 'conflict',
      message: expect.stringMatching(/rule/),
    });
    expect(await holds(member)).toBe(true);
  });

  it('drops the hand enrolment of a person a rule also covers, who then stays until the rule lets go', async () => {
    const sales = await group();
    const member = await memberOf(sales.id);
    await admin.call('put', byHand(member));
    await save(groupTarget(sales.id));

    const res = await admin.call('delete', byHand(member));

    expect(res.status).toBe(200);
    expect(Enrolment.parse(res.body)).toMatchObject({ removedAt: null, byHand: false });

    await w.db.delete(groupMembers).where(eq(groupMembers.userId, member));

    expect(await holds(member)).toBe(false);
  });
});

describe('a group that a rule uses', () => {
  it('cannot be deleted, and the answer says why', async () => {
    const sales = await group();
    await save(groupTarget(sales.id));

    const res = await admin.call('delete', `/groups/${sales.id}`);

    expect(res.status).toBe(409);
    expect(errorOf(res).message).toMatch(/enrolment rule/);
    expect(await rulesOf()).toHaveLength(1);
  });
});

describe('what a learner and a progress report see', () => {
  it('is the same as for an enrolment made by hand, through the routes that were there', async () => {
    const sales = await group();
    const learner = await w.actor();
    await memberOf(sales.id, learner.id);
    await w.db.update(schema.courses).set({ published: true }).where(eq(schema.courses.id, course));
    await save(groupTarget(sales.id));
    const mine = async () =>
      (
        (await learner.call('get', '/me/courses')).body as { items: { course: { id: string } }[] }
      ).items.map((item) => item.course.id);
    const reported = async () =>
      (
        (await admin.call('get', `/progress/courses/${course}/learners`)).body as {
          items: { userId: string; enrolmentId: string; removedAt: string | null }[];
        }
      ).items.find((item) => item.userId === learner.id);

    expect(await mine()).toContain(course);
    expect((await learner.call('post', `/me/courses/${course}/launch`)).status).toBe(200);
    const first = await reported();
    expect(first?.removedAt).toBeNull();

    await w.db.delete(groupMembers).where(eq(groupMembers.userId, learner.id));

    expect(await mine()).not.toContain(course);
    expect((await learner.call('post', `/me/courses/${course}/launch`)).status).toBe(403);
    expect((await reported())?.removedAt).not.toBeNull();

    await memberOf(sales.id, learner.id);

    expect(await mine()).toContain(course);
    expect(await reported()).toEqual(first);
  });
});
