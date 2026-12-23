import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { enrolmentOf, joinGroup, seedRule } from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import { seedAssignment, seedPath } from '../../__tests__/learning-paths.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import { auditEvents } from '../../schema.js';
import { enrolByHand, removeByHand } from '../enrol-by-hand.js';

let t: OpenTestDb;
let org: string;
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
  course = await seedCourse(t.db, org);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-1' };
});

const person = () => seedPerson(t.db, org, { status: 'active' });
const records = () =>
  t.db
    .select({
      action: auditEvents.action,
      by: auditEvents.actorId,
      type: auditEvents.targetType,
      who: auditEvents.targetId,
      details: auditEvents.details,
      requestId: auditEvents.requestId,
    })
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, org))
    .orderBy(asc(auditEvents.createdAt));
const said = async () => (await records()).map(({ action, details }) => [action, details]);
const isIn = async (userId: string) => {
  const row = await enrolmentOf(t.db, userId, course);
  return row !== undefined && row.removedAt === null;
};
const asked = (userId: string) => ({ courseId: course, userId });

describe('the record of an enrolment by hand', () => {
  it('is about the person, one for each, and names the course by its id', async () => {
    const [ada, bo] = [await person(), await person()];
    await enrolByHand(t.db, actor, asked(ada));
    await enrolByHand(t.db, actor, asked(bo));
    const added = {
      action: 'enrolment.added',
      by: actor.id,
      type: 'person',
      details: { courseId: course },
      requestId: 'req-1',
    };
    expect(await records()).toEqual([
      { ...added, who: ada },
      { ...added, who: bo },
    ]);
  });

  it('is kept once for each change, and not when nothing changed', async () => {
    const ada = asked(await person());
    await enrolByHand(t.db, actor, ada);
    expect(await enrolByHand(t.db, actor, ada)).toMatchObject({ changed: false });
    await removeByHand(t.db, actor, ada);
    expect(await removeByHand(t.db, actor, ada)).toMatchObject({ changed: false });
    await enrolByHand(t.db, actor, ada);
    expect(await said()).toEqual([
      ['enrolment.added', { courseId: course }],
      ['enrolment.removed', { courseId: course }],
      ['enrolment.added', { courseId: course }],
    ]);
  });

  it('is not there when nobody was enrolled', async () => {
    const gone = { status: 'deactivated', deactivatedAt: new Date() } as const;
    const left = await seedPerson(t.db, org, gone);
    const stranger = await seedPerson(t.db, await seedOrganisation(t.db));
    expect(await enrolByHand(t.db, actor, asked(left))).toEqual({ status: 'person_deactivated' });
    expect(await enrolByHand(t.db, actor, asked(stranger))).toEqual({ status: 'person_not_found' });
    const elsewhere = { courseId: crypto.randomUUID(), userId: await person() };
    expect(await enrolByHand(t.db, actor, elsewhere)).toEqual({ status: 'course_not_found' });
    expect(await removeByHand(t.db, actor, asked(stranger))).toEqual({ status: 'not_enrolled' });
    expect(await records()).toEqual([]);
  });

  it('is written with the change or not at all', async () => {
    const ada = await person();
    const broken = { ...actor, id: 'not-an-id' };
    await expect(enrolByHand(t.db, broken, asked(ada))).rejects.toThrow();
    expect(await enrolmentOf(t.db, ada, course)).toBeUndefined();

    await enrolByHand(t.db, actor, asked(ada));
    await expect(removeByHand(t.db, broken, asked(ada))).rejects.toThrow();
    expect(await isIn(ada)).toBe(true);
    expect(await said()).toHaveLength(1);
  });
});

const COVERED = {
  rule: async (ada: string) => {
    const groupId = await seedGroup(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId });
    await joinGroup(t.db, { organisationId: org, userId: ada }, groupId);
  },
  path: async (ada: string) => {
    const path = await seedPath(t.db, org, [course]);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: ada });
  },
};

describe.each(['rule', 'path'] as const)('a person covered by a %s', (keptBy) => {
  it('is not said to be enrolled by hand', async () => {
    const ada = await person();
    await COVERED[keptBy](ada);
    expect(await isIn(ada)).toBe(true);
    expect(await records()).toEqual([]);
    expect(await removeByHand(t.db, actor, asked(ada))).toEqual({ status: `held_by_${keptBy}` });
    expect(await records()).toEqual([]);
  });

  it('stays enrolled when the enrolment by hand is taken back, and the record says why', async () => {
    const ada = await person();
    await COVERED[keptBy](ada);
    await enrolByHand(t.db, actor, asked(ada));
    expect(await removeByHand(t.db, actor, asked(ada))).toMatchObject({ status: 'kept_by_rule' });
    expect(await isIn(ada)).toBe(true);
    expect(await said()).toEqual([
      ['enrolment.added', { courseId: course }],
      ['enrolment.removed', { courseId: course, keptBy }],
    ]);
  });
});
