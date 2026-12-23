import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { enrolmentOf, joinGroup, standing, withStatus } from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  dbNow,
  hoursFrom,
  learnerOf,
  onPath,
  seedAssignment,
  seedPath,
} from '../../__tests__/learning-paths.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { deleteGroup } from '../../groups/index.js';
import * as schema from '../../schema.js';
import { changeAssignmentDue, deleteAssignment } from '../assignment-change.js';
import { listAssignments } from '../assignment-read.js';
import { createAssignment } from '../assignments.js';
import { setPathCourses } from '../path-courses.js';
import { createPath, deletePath, findPath, listPaths, updatePath } from '../paths.js';
import { type AssignmentTargetValues, type DueValues, type PathActor } from '../types.js';

let t: OpenTestDb;
let org: string;
let actor: PathActor;
let path: string;
let first: string;
let second: string;
let someone: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  const admin = await seedPerson(t.db, org, withStatus('active'));
  actor = { organisationId: org, id: admin, requestId: null };
  first = await seedCourse(t.db, org);
  second = await seedCourse(t.db, org);
  path = await seedPath(t.db, org, [first, second]);
  someone = await seedPerson(t.db, org, withStatus('active'));
});

const NONE: DueValues = { kind: 'none' };
const toPerson = (): AssignmentTargetValues => ({ kind: 'person', userId: someone });
const assign = (target: AssignmentTargetValues, due: DueValues = NONE, pathId = path) =>
  createAssignment(t.db, actor, { pathId, target, due });
const setTo = (courseIds: string[], mayEnrol = true) =>
  setPathCourses(t.db, actor, { pathId: path, courseIds, mayEnrol });
const recorded = async () =>
  (
    await t.db
      .select({ action: schema.auditEvents.action, details: schema.auditEvents.details })
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.organisationId, org))
      .orderBy(schema.auditEvents.createdAt)
  ).map((row) => [row.action, row.details]);

describe('building a path', () => {
  it('makes, finds, renames and lists it, in title order', async () => {
    const made = await createPath(t.db, actor, { title: 'Onboarding', description: null });
    expect(made).toMatchObject({ title: 'Onboarding', courseCount: 0, courses: [] });
    await updatePath(t.db, actor, made.id, { title: 'Arrival' });
    expect((await findPath(t.db, org, made.id))?.title).toBe('Arrival');
    const page = await listPaths(t.db, { organisationId: org, limit: 10 });
    expect(page.items.map((item) => item.title)).toEqual(['Arrival', 'Compliance 2027']);
    expect(await recorded()).toEqual([
      ['learning_path.created', {}],
      ['learning_path.updated', { changed: ['title'] }],
    ]);
  });

  it('is not seen from another organisation', async () => {
    const other = await seedOrganisation(t.db);
    expect(await findPath(t.db, other, path)).toBeUndefined();
    const stranger = { organisationId: other, id: null, requestId: null };
    expect(await updatePath(t.db, stranger, path, { title: 'Mine' })).toBeUndefined();
    expect(await deletePath(t.db, stranger, path)).toBe('not_found');
  });

  it('keeps its courses in the order they were given', async () => {
    const result = await setTo([second, first]);
    expect(result).toMatchObject({ status: 'set' });
    expect((await findPath(t.db, org, path))?.courses.map((c) => c.id)).toEqual([second, first]);
  });

  it('counts the courses it shows, when one goes while the path is read', async () => {
    let reads = 0;
    // The course leaves the path after the path itself was read and before its courses are.
    const db = new Proxy(t.db, {
      get: (target, key) => {
        if (key === 'select' && (reads += 1) === 2) {
          // `then` sends it at once: a statement waits until someone asks for its answer.
          void target
            .execute(
              sql`delete from learning_path_courses where path_id = ${path} and course_id = ${first}`,
            )
            .then(() => undefined);
        }
        return Reflect.get(target, key) as unknown;
      },
    });

    const read = await findPath(db, org, path);

    expect(read?.courses.map((course) => course.id)).toEqual([second]);
    expect(read?.courseCount).toBe(1);
  });

  it('refuses a course the organisation does not have, and changes nothing', async () => {
    const foreign = await seedCourse(t.db, await seedOrganisation(t.db));
    expect(await setTo([first, foreign])).toEqual({ status: 'course_not_found' });
    expect((await findPath(t.db, org, path))?.courses).toHaveLength(2);
  });

  it('enrols and unenrols people on the path, and leaves the rest of their rows alone', async () => {
    const third = await seedCourse(t.db, org);
    await assign(toPerson());
    const kept = await enrolmentOf(t.db, someone, first);
    await setTo([third, first]);
    expect(await standing(t.db, third)).toEqual([someone]);
    expect(await standing(t.db, second)).toEqual([]);
    expect(await enrolmentOf(t.db, someone, first)).toEqual(kept);
  });

  it('of a path given to people needs someone who may enrol', async () => {
    expect(await setTo([first], false)).toMatchObject({ status: 'set' });
    await assign(toPerson());
    expect(await setTo([second], false)).toEqual({ status: 'assigned' });
    expect((await findPath(t.db, org, path))?.courses.map((c) => c.id)).toEqual([first]);
  });

  it('is deleted only once nobody is given it', async () => {
    const given = await assign(toPerson());
    expect(await deletePath(t.db, actor, path)).toBe('in_use');
    if (!('assignment' in given)) {
      throw new Error('not assigned');
    }
    await deleteAssignment(t.db, actor, { pathId: path, assignmentId: given.assignment.id });
    expect(await deletePath(t.db, actor, path)).toBe('deleted');
    expect(await learnerOf(t.db, path, someone)).toBeUndefined();
  });
});

describe('giving a path', () => {
  it('answers the assignment, named, and records it without a name', async () => {
    const result = await assign(toPerson(), { kind: 'relative', days: 30 });
    expect(result).toMatchObject({
      status: 'created',
      assignment: {
        target: { kind: 'person', userId: someone },
        due: { kind: 'relative', days: 30 },
      },
    });
    const [[action, details]] = await recorded();
    expect(action).toBe('learning_path.assigned');
    expect(details).toMatchObject({ kind: 'person', due: 'relative' });
  });

  it('a second time with the same due date changes nothing', async () => {
    const at = hoursFrom(await dbNow(t.db), 48).toISOString();
    await assign(toPerson(), { kind: 'fixed', at });
    const again = await assign(toPerson(), { kind: 'fixed', at: at.replace('Z', '+00:00') });
    expect(again.status).toBe('exists');
    expect(await recorded()).toHaveLength(1);
  });

  it('a second time once its due date has passed still answers the assignment', async () => {
    const at = hoursFrom(await dbNow(t.db), -1);
    const id = await seedAssignment(
      t.db,
      org,
      path,
      { kind: 'person', userId: someone },
      { dueAt: at },
    );
    const again = await assign(toPerson(), { kind: 'fixed', at: at.toISOString() });
    expect(again).toMatchObject({ status: 'exists', assignment: { id } });
  });

  it('a second time with another due date says which assignment to change', async () => {
    const made = await assign(toPerson(), { kind: 'relative', days: 30 });
    const again = await assign(toPerson(), { kind: 'relative', days: 60 });
    expect(again).toEqual({
      status: 'differs',
      id: 'assignment' in made ? made.assignment.id : undefined,
    });
  });

  it('refuses a fixed due date that is not later than now', async () => {
    const at = (await dbNow(t.db)).toISOString();
    expect(await assign(toPerson(), { kind: 'fixed', at })).toEqual({ status: 'due_passed' });
    expect(await onPath(t.db, path)).toEqual([]);
  });

  it('refuses what the organisation does not have, and a deactivated person', async () => {
    const other = await seedOrganisation(t.db);
    const group: AssignmentTargetValues = { kind: 'group', groupId: await seedGroup(t.db, other) };
    const orgUnitId = await seedUnit(t.db, other);
    expect(await assign(group)).toEqual({ status: 'target_not_found' });
    expect(await assign({ kind: 'unit', orgUnitId, includeDescendants: true })).toEqual({
      status: 'target_not_found',
    });
    expect(await assign(toPerson(), NONE, someone)).toEqual({ status: 'path_not_found' });
    const gone = await seedPerson(t.db, org, withStatus('deactivated'));
    expect(await assign({ kind: 'person', userId: gone })).toEqual({
      status: 'person_deactivated',
    });
  });

  it('keeps a group it uses from being deleted, with its people in it', async () => {
    const groupId = await seedGroup(t.db, org);
    await joinGroup(t.db, { organisationId: org, userId: someone }, groupId);
    await assign({ kind: 'group', groupId });
    expect(await deleteGroup(t.db, org, groupId)).toBe('in_use');
    expect(await onPath(t.db, path)).toEqual([someone]);
  });
});

describe('changing an assignment', () => {
  const given = async (due: DueValues = NONE) => {
    const made = await assign(toPerson(), due);
    if (!('assignment' in made)) {
      throw new Error('not assigned');
    }
    return { pathId: path, assignmentId: made.assignment.id };
  };

  it('moves the due date and records it', async () => {
    const where = await given();
    const at = hoursFrom(await dbNow(t.db), 48).toISOString();
    const result = await changeAssignmentDue(t.db, actor, { ...where, due: { kind: 'fixed', at } });
    expect(result).toMatchObject({ status: 'changed', assignment: { due: { kind: 'fixed', at } } });
    expect((await learnerOf(t.db, path, someone)).dueAt?.toISOString()).toBe(at);
    expect((await recorded()).at(-1)).toMatchObject([
      'learning_path.assignment_changed',
      { due: 'fixed' },
    ]);
  });

  it('refuses a date that has passed, and an assignment of another path', async () => {
    const where = await given();
    const at = (await dbNow(t.db)).toISOString();
    const due = { kind: 'fixed', at } as const;
    expect(await changeAssignmentDue(t.db, actor, { ...where, due })).toEqual({
      status: 'due_passed',
    });
    const elsewhere = { ...where, pathId: await seedPath(t.db, org), due: NONE };
    expect(await changeAssignmentDue(t.db, actor, elsewhere)).toEqual({ status: 'not_found' });
    expect(await deleteAssignment(t.db, actor, elsewhere)).toBe('not_found');
  });

  it('taken away, the path and its courses go, and the assignment leaves the list', async () => {
    const where = await given();
    expect(await deleteAssignment(t.db, actor, where)).toBe('deleted');
    expect(await onPath(t.db, path)).toEqual([]);
    expect(await standing(t.db, first)).toEqual([]);
    const filter = { organisationId: org, pathId: path, limit: 10 };
    expect((await listAssignments(t.db, filter))?.items).toEqual([]);
  });
});
