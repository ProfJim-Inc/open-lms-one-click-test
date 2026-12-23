import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pathCounts, schema } from '@open-lms/db';
import {
  openTestDb,
  seedCourse,
  seedOrganisation,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { scimClient } from '../../__tests__/scim.js';

const {
  learningPathAssignments,
  learningPathCourses,
  learningPathCoverage,
  learningPathLearners,
  learningPaths,
} = schema;
const DUE = new Date('2026-01-31T17:00:00.000Z');

let t: OpenTestDb;
let org: string;
let client: Awaited<ReturnType<typeof scimClient>>;
let path: string;
let people = 0;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  client = await scimClient(t, org);
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  const values = { organisationId: org, title: 'Compliance 2027' };
  [{ id: path }] = await t.db.insert(learningPaths).values(values).returning();
  const courseId = await seedCourse(t.db, org, { published: true });
  await t.db
    .insert(learningPathCourses)
    .values({ organisationId: org, pathId: path, courseId, position: 0 });
});

async function addUser(): Promise<string> {
  people += 1;
  const userName = `path-${people}@example.test`;
  return (await client.call('post', '/Users', { userName }).expect(201)).body.id as string;
}

async function addGroup(member: string): Promise<string> {
  const input = { displayName: `Path group ${people}`, members: [{ value: member }] };
  return (await client.call('post', '/Groups', input).expect(201)).body.id as string;
}

/** Gives the path, as if they had it before DUE and that date has passed. */
async function giveLate(
  target: { kind: 'group'; groupId: string } | { kind: 'unit'; orgUnitId: string },
): Promise<void> {
  const [{ id }] = await t.db
    .insert(learningPathAssignments)
    .values({ organisationId: org, pathId: path, ...target })
    .returning();
  await t.db
    .update(learningPathCoverage)
    .set({ since: DUE })
    .where(eq(learningPathCoverage.assignmentId, id));
  await t.db
    .update(learningPathAssignments)
    .set({ dueAt: DUE })
    .where(eq(learningPathAssignments.id, id));
}

const rowOf = async (userId: string) => {
  const mine = and(eq(learningPathLearners.pathId, path), eq(learningPathLearners.userId, userId));
  return (await t.db.select().from(learningPathLearners).where(mine))[0];
};
const counts = () => pathCounts(t.db, { organisationId: org, units: 'all' }, path);

describe('a person the directory deletes', () => {
  it('loses a path that came with one of its groups', async () => {
    const userId = await addUser();
    await giveLate({ kind: 'group', groupId: await addGroup(userId) });
    expect(await counts()).toMatchObject({ learners: 1, overdue: 1 });

    await client.call('delete', `/Users/${userId}`).expect(204);

    expect((await rowOf(userId)).removedAt).not.toBeNull();
    expect(await counts()).toMatchObject({ learners: 0, overdue: 0 });
  });

  it('is late no more on a path given to their unit, and late again once let back in', async () => {
    const userId = await addUser();
    const orgUnitId = await seedUnit(t.db, org);
    await t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId, userId });
    await giveLate({ kind: 'unit', orgUnitId });

    await client.call('delete', `/Users/${userId}`).expect(204);
    expect(await counts()).toMatchObject({ learners: 0, overdue: 0 });

    await t.db
      .update(schema.users)
      .set({ status: 'active', deactivatedAt: null, scimDeletedAt: null })
      .where(eq(schema.users.id, userId));
    expect(await counts()).toMatchObject({ learners: 1, overdue: 1 });
    expect(await rowOf(userId)).toMatchObject({ dueAt: DUE, removedAt: null });
  });
});
