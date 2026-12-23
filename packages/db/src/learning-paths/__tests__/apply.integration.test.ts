import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  enrolmentOf,
  joinGroup,
  joinUnit,
  leaveGroup,
  leaveUnit,
  moveUnit,
  setStatus,
  standing,
  withStatus,
} from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  applyAllPaths,
  dropAssignment,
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
import { enrol, removeEnrolment } from '../../courses/index.js';

let t: OpenTestDb;
let org: string;
let first: string;
let second: string;
let path: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  first = await seedCourse(t.db, org);
  second = await seedCourse(t.db, org);
  path = await seedPath(t.db, org, [first, second]);
});

const person = (status: 'invited' | 'active' | 'deactivated' = 'active') =>
  seedPerson(t.db, org, withStatus(status));
const sorted = (...ids: string[]) => [...ids].sort();
const NOTHING = { added: 0, restored: 0, removed: 0, redated: 0 };

describe('giving a path', () => {
  it('to a person puts them on it and enrols them in every course of it', async () => {
    const someone = await person();
    await person();
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });

    expect(await onPath(t.db, path)).toEqual([someone]);
    expect(await standing(t.db, first)).toEqual([someone]);
    expect(await standing(t.db, second)).toEqual([someone]);
    expect((await enrolmentOf(t.db, someone, first)).byHand).toBe(false);
  });

  it('to a group, a unit with the units below, or everyone covers whoever they hold', async () => {
    const group = await seedGroup(t.db, org);
    const top = await seedUnit(t.db, org, { name: 'Sales' });
    const below = await seedUnit(t.db, org, { name: 'North', parentId: top });
    const [inGroup, inBelow, nowhere] = [await person(), await person(), await person()];
    await joinGroup(t.db, { organisationId: org, userId: inGroup }, group);
    await joinUnit(t.db, { organisationId: org, userId: inBelow }, below);

    await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    await seedAssignment(t.db, org, path, {
      kind: 'unit',
      orgUnitId: top,
      includeDescendants: true,
    });
    expect(await onPath(t.db, path)).toEqual(sorted(inGroup, inBelow));

    const everyone = await seedPath(t.db, org, [first]);
    await seedAssignment(t.db, org, everyone, { kind: 'organisation' });
    expect(await onPath(t.db, everyone)).toEqual(sorted(inGroup, inBelow, nowhere));
  });

  it('never newly gives it to someone deactivated', async () => {
    const gone = await person('deactivated');
    await seedAssignment(t.db, org, path, { kind: 'organisation' });
    expect(await onPath(t.db, path)).toEqual([]);
    expect(await standing(t.db, first)).toEqual([]);
    expect(gone).toBeDefined();
  });

  it('changes nothing when applied again', async () => {
    await person();
    await seedAssignment(t.db, org, path, { kind: 'organisation' });
    expect(await applyAllPaths(t.db, org)).toEqual(NOTHING);
  });
});

describe('people coming and going', () => {
  it('a person who joins the group later is given the path then', async () => {
    const group = await seedGroup(t.db, org);
    await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    const later = await person();
    await joinGroup(t.db, { organisationId: org, userId: later }, group);
    expect(await onPath(t.db, path)).toEqual([later]);
    expect(await standing(t.db, second)).toEqual([later]);
  });

  it('a person added to the organisation is given a path given to everyone', async () => {
    await seedAssignment(t.db, org, path, { kind: 'organisation' });
    const hired = await person();
    expect(await onPath(t.db, path)).toEqual([hired]);
  });

  it('leaving takes the path and its courses away, and keeps the row and progress', async () => {
    const group = await seedGroup(t.db, org);
    const leaver = await person();
    await joinGroup(t.db, { organisationId: org, userId: leaver }, group);
    await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    const before = await learnerOf(t.db, path, leaver);

    await leaveGroup(t.db, leaver, group);

    const after = await learnerOf(t.db, path, leaver);
    expect(after.id).toBe(before.id);
    expect(after.removedAt).not.toBeNull();
    expect(await standing(t.db, first)).toEqual([]);
    expect((await enrolmentOf(t.db, leaver, first)).removedAt).not.toBeNull();
  });

  it('coming back restores the same row with the same moment of being given it', async () => {
    const group = await seedGroup(t.db, org);
    const back = await person();
    await joinGroup(t.db, { organisationId: org, userId: back }, group);
    await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    const before = await learnerOf(t.db, path, back);

    await leaveGroup(t.db, back, group);
    await joinGroup(t.db, { organisationId: org, userId: back }, group);

    const after = await learnerOf(t.db, path, back);
    expect(after).toEqual(before);
    expect(await standing(t.db, first)).toEqual([back]);
  });

  it('a person still covered by another assignment keeps the path', async () => {
    const group = await seedGroup(t.db, org);
    const kept = await person();
    await joinGroup(t.db, { organisationId: org, userId: kept }, group);
    await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    await seedAssignment(t.db, org, path, { kind: 'person', userId: kept });

    await leaveGroup(t.db, kept, group);
    expect(await onPath(t.db, path)).toEqual([kept]);
  });

  it('a unit moved under an assigned unit brings its people onto the path', async () => {
    const top = await seedUnit(t.db, org, { name: 'Sales' });
    const loose = await seedUnit(t.db, org, { name: 'East' });
    const moved = await person();
    await joinUnit(t.db, { organisationId: org, userId: moved }, loose);
    await seedAssignment(t.db, org, path, {
      kind: 'unit',
      orgUnitId: top,
      includeDescendants: true,
    });

    await moveUnit(t.db, loose, top);
    expect(await onPath(t.db, path)).toEqual([moved]);
    await moveUnit(t.db, loose, null);
    expect(await onPath(t.db, path)).toEqual([]);
  });

  it('deactivation keeps the row; reactivation gives the path again if it was lost', async () => {
    const unit = await seedUnit(t.db, org, { name: 'Sales' });
    const someone = await person();
    await joinUnit(t.db, { organisationId: org, userId: someone }, unit);
    await seedAssignment(t.db, org, path, { kind: 'unit', orgUnitId: unit });

    await setStatus(t.db, someone, 'deactivated');
    expect(await onPath(t.db, path)).toEqual([someone]);
    await leaveUnit(t.db, someone, unit);
    await joinUnit(t.db, { organisationId: org, userId: someone }, unit);
    expect(await onPath(t.db, path)).toEqual([]);

    await setStatus(t.db, someone, 'active');
    expect(await onPath(t.db, path)).toEqual([someone]);
  });
});

describe('the courses of a path', () => {
  it('a course held by hand stays when the path goes', async () => {
    const someone = await person();
    await enrol(t.db, { organisationId: org, userId: someone, courseId: first });
    const given = await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });

    await dropAssignment(t.db, given);
    expect(await standing(t.db, first)).toEqual([someone]);
    expect(await standing(t.db, second)).toEqual([]);
  });

  it('a course put in the place of another moves everyone from one to the other', async () => {
    const [third, someone] = [await seedCourse(t.db, org), await person()];
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await t.db.execute(
      sql`update learning_path_courses set course_id = ${third}
          where path_id = ${path} and course_id = ${first}`,
    );
    expect(await standing(t.db, first)).toEqual([]);
    expect(await standing(t.db, third)).toEqual([someone]);
  });

  it('a course the path holds cannot be taken away by hand', async () => {
    const someone = await person();
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    const result = await removeEnrolment(t.db, {
      organisationId: org,
      userId: someone,
      courseId: first,
    });
    expect(result.status).toBe('held_by_path');
    expect(await standing(t.db, first)).toEqual([someone]);
  });
});
