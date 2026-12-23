import { eq } from 'drizzle-orm';
import { AssignmentSaved, ErrorBody, LearningPath } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedPerson } from '@open-lms/db/testing';
import { type Actor, type World } from './world.js';

const {
  enrolments,
  learningPathAssignments,
  learningPathCoverage,
  orgUnitMembers,
  roleAssignments,
} = schema;

export const UNKNOWN = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
export const NO_DUE = { kind: 'none' };
export const PAST = new Date('2026-01-31T17:00:00.000Z');

export const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;
export const toPerson = (userId: string) => ({ kind: 'person', userId });

/** What the tests of the learning path routes do again and again, over HTTP where they can. */
export function pathCalls(w: World, admin: Actor) {
  const course = (title: string, published = true) => seedCourse(w.db, w.org, { title, published });

  const path = async (courseIds: string[] = [], title = 'Compliance 2027'): Promise<string> => {
    const made = await admin.call('post', '/learning-paths', { title });
    const { id } = LearningPath.parse(made.body);
    if (courseIds.length > 0) {
      await admin.call('put', `/learning-paths/${id}/courses`, { courseIds });
    }
    return id;
  };

  const assign = (pathId: string, target: object, due: object = NO_DUE) =>
    admin.call('post', `/learning-paths/${pathId}/assignments`, { target, due });

  const give = async (pathId: string, target: object, due: object = NO_DUE): Promise<string> =>
    AssignmentSaved.parse((await assign(pathId, target, due)).body).id;

  /** The API takes no past due date, so a test that needs one lets it pass in the tables. */
  const letDuePass = async (assignmentId: string): Promise<void> => {
    await w.db
      .update(learningPathCoverage)
      .set({ since: PAST })
      .where(eq(learningPathCoverage.assignmentId, assignmentId));
    await w.db
      .update(learningPathAssignments)
      .set({ dueAt: PAST, dueDays: null })
      .where(eq(learningPathAssignments.id, assignmentId));
  };

  const complete = async (userId: string, courseId: string): Promise<void> => {
    await w.db
      .insert(enrolments)
      .values({ organisationId: w.org, userId, courseId, completedAt: PAST })
      .onConflictDoUpdate({
        target: [enrolments.userId, enrolments.courseId],
        set: { completedAt: PAST },
      });
  };

  const placedIn = async (orgUnitId: string): Promise<string> => {
    const userId = await seedPerson(w.db, w.org, { status: 'active' });
    await w.db.insert(orgUnitMembers).values({ organisationId: w.org, orgUnitId, userId });
    return userId;
  };

  /** A person whose only role is manager of this unit and what is below it. */
  const managerOf = async (orgUnitId: string): Promise<Actor> => {
    const manager = await w.actor();
    await w.db
      .insert(roleAssignments)
      .values({ organisationId: w.org, userId: manager.id, orgUnitId, role: 'manager' });
    return manager;
  };

  return { course, path, assign, give, letDuePass, complete, placedIn, managerOf };
}
