import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  applyAll,
  enrolmentOf,
  joinGroup,
  leaveGroup,
  rulesVersion,
  seedRule,
  standing,
} from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { enrol, removeEnrolment } from '../../courses/index.js';
import * as schema from '../../schema.js';

const { enrolments } = schema;

let t: OpenTestDb;
let org: string;
let course: string;
let group: string;
let learner: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  course = await seedCourse(t.db, org);
  group = await seedGroup(t.db, org);
  learner = await seedPerson(t.db, org, { status: 'active' });
  await seedRule(t.db, org, course, { kind: 'group', groupId: group });
});

const target = () => ({ organisationId: org, courseId: course, userId: learner });
const join = () => joinGroup(t.db, { organisationId: org, userId: learner }, group);
const leave = () => leaveGroup(t.db, learner, group);
const row = () => enrolmentOf(t.db, learner, course);

describe('enrolling by hand', () => {
  it('marks a new enrolment as made by hand', async () => {
    await enrol(t.db, target());

    expect(await row()).toMatchObject({ byHand: true, removedAt: null });
  });

  it('marks an enrolment a rule made, so it outlasts the rule', async () => {
    await join();
    expect((await row()).byHand).toBe(false);

    const result = await enrol(t.db, target());

    expect(result).toMatchObject({ status: 'enrolled', enrolment: { byHand: true } });
    await leave();
    expect(await standing(t.db, course)).toEqual([learner]);
  });

  it('brings back, as made by hand, an enrolment a rule stopped covering', async () => {
    await join();
    const { id } = await row();
    await leave();

    await enrol(t.db, target());

    expect(await row()).toMatchObject({ id, byHand: true, removedAt: null });
  });
});

describe('removing by hand', () => {
  it('takes the course away when nothing else holds it', async () => {
    await enrol(t.db, target());

    const result = await removeEnrolment(t.db, target());

    expect(result).toMatchObject({ status: 'removed', enrolment: { byHand: true } });
    expect(await standing(t.db, course)).toEqual([]);
  });

  it('only drops the hand part while a rule covers the person', async () => {
    await join();
    await enrol(t.db, target());

    const result = await removeEnrolment(t.db, target());

    expect(result).toMatchObject({
      status: 'kept_by_rule',
      enrolment: { byHand: false, removedAt: null },
    });
    expect(await standing(t.db, course)).toEqual([learner]);
  });

  it('then lets the course go once the rule stops covering them', async () => {
    await join();
    await enrol(t.db, target());
    await removeEnrolment(t.db, target());

    await leave();

    expect(await standing(t.db, course)).toEqual([]);
  });

  it('is refused, and changes nothing, when only a rule holds the enrolment', async () => {
    await join();
    const before = await row();

    expect(await removeEnrolment(t.db, target())).toEqual({ status: 'held_by_rule' });
    expect(await row()).toEqual(before);
  });

  it('answers the same for an enrolment that is already removed', async () => {
    await enrol(t.db, target());
    const first = await removeEnrolment(t.db, target());

    expect(await removeEnrolment(t.db, target())).toEqual({ ...first, changed: false });
  });

  it('finds nothing for a person who was never enrolled', async () => {
    expect(await removeEnrolment(t.db, target())).toEqual({ status: 'not_enrolled' });
  });

  it('removes a standing enrolment that neither a hand nor a rule accounts for', async () => {
    await enrol(t.db, target());
    await t.db.update(enrolments).set({ byHand: false }).where(eq(enrolments.userId, learner));

    expect(await removeEnrolment(t.db, target())).toMatchObject({ status: 'removed' });
    expect(await standing(t.db, course)).toEqual([]);
  });

  it('waits its turn behind the rules of the organisation', async () => {
    await enrol(t.db, target());
    const before = await rulesVersion(t.db, org);

    await removeEnrolment(t.db, target());

    expect(await rulesVersion(t.db, org)).toBeGreaterThan(before);
  });

  it('leaves nothing for a later apply to put right', async () => {
    await join();
    await enrol(t.db, target());
    await removeEnrolment(t.db, target());
    await leave();
    await enrol(t.db, target());
    await removeEnrolment(t.db, target());

    expect(await applyAll(t.db, org)).toEqual({ enrolled: 0, restored: 0, removed: 0 });
  });
});
