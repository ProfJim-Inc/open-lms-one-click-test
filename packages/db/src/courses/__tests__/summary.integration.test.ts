import { expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson } from '../../__tests__/test-db.js';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { enrolments } from '../../schema.js';
import { summariseMyCourses } from '../lists.js';

it('includes completions after unpublishing and ignores removals, peers and unfinished drafts across pages', async () => {
  const t = await openTestDb();
  try {
    const organisationId = await seedOrganisation(t.db);
    const userId = await seedPerson(t.db, organisationId);
    const peer = await seedPerson(t.db, organisationId);
    for (let i = 0; i < 30; i++) {
      const courseId = await seedCourse(t.db, organisationId, { published: i > 1 });
      await t.db.insert(enrolments).values({
        organisationId,
        courseId,
        userId: i === 3 ? peer : userId,
        completedAt: i === 0 ? new Date() : null,
        removedAt: i === 2 ? new Date() : null,
      });
    }
    expect(await summariseMyCourses(t.db, { organisationId, userId })).toEqual({
      total: 27,
      notStarted: 26,
      inProgress: 0,
      completed: 1,
    });
  } finally {
    await t.close();
  }
});
