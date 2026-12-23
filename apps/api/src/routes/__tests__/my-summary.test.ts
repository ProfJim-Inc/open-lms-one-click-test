import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MyLearningSummary } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;

beforeAll(async () => {
  w = await openWorld();
});

afterAll(async () => {
  await w.close();
});

async function enrol({ id: userId }: Actor, title: string): Promise<string> {
  const courseId = await seedCourse(w.db, w.org, { title, completionRule: 'on_open' });
  await w.db.insert(schema.enrolments).values({ organisationId: w.org, userId, courseId });
  return courseId;
}

const summaryOf = async (person: Actor, query = '') =>
  MyLearningSummary.parse((await person.call('get', `/me/progress/summary${query}`)).body);

describe('GET /me/progress/summary', () => {
  it('follows what a learner does: a course they open and finish counts at once', async () => {
    const learner = await w.actor();
    const courseId = await enrol(learner, 'Fire safety');
    await enrol(learner, 'Not yet');
    expect(await summaryOf(learner)).toMatchObject({
      courses: { total: 2, notStarted: 2, inProgress: 0, completed: 0 },
      recent: [],
    });

    await learner.call('post', `/me/courses/${courseId}/launch`);

    const summary = await summaryOf(learner);
    expect(summary.courses).toEqual({ total: 2, notStarted: 1, inProgress: 0, completed: 1 });
    expect(summary.months.at(-1)).toEqual({ month: summary.asOf.slice(0, 7), completed: 1 });
    expect(summary.recent).toMatchObject([{ courseId, state: 'completed', progress: 1 }]);
  });

  it('gives an admin their own numbers, and never those of someone they name', async () => {
    const learner = await w.actor();
    await enrol(learner, 'Private');
    const admin = await w.actor(['admin']);
    for (const query of ['', `?userId=${learner.id}`]) {
      const res = await admin.call('get', `/me/progress/summary${query}`);
      expect(JSON.stringify(res.body)).not.toContain('Private');
      if (res.status === 200) {
        expect(MyLearningSummary.parse(res.body).courses.total).toBe(0);
      }
    }
  });
});
