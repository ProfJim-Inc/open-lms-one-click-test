import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { seedCourse } from '@open-lms/db/testing';
import { MyCourseList, MyCourse } from '@open-lms/contracts';
import { openWorld, type World, type Actor } from '../../__tests__/world.js';
import { connect } from './mcp-client.js';

let w: World;
let learner: Actor;
let courseId: string;

async function enrol(actor: Actor) {
  const { organisationId, id: userId } = actor;
  const id = await seedCourse(w.db, organisationId);
  await w.db.insert(schema.enrolments).values({ organisationId, userId, courseId: id });
  return id;
}

beforeAll(async () => {
  w = await openWorld({ mcp: true });
  learner = await w.actor();
  courseId = await enrol(learner);
  await enrol(learner);
});
afterAll(async () => w.close());

async function call(name: string, args: Record<string, unknown>, as = learner) {
  const { client, close } = await connect(w.server, as.token);
  try {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as { text: string }[])[0].text;
    return { failed: !!result.isError, text };
  } finally {
    await close();
  }
}

describe('learner course reads over MCP', () => {
  it('pages through only my enrolments using the same cursor as HTTP', async () => {
    const first = await call('list_my_courses', { limit: 1 });
    const page = MyCourseList.parse(JSON.parse(first.text));
    expect(page).toEqual((await learner.call('get', '/me/courses?limit=1')).body);
    expect(page.items).toHaveLength(1);
    const second = MyCourseList.parse(
      JSON.parse((await call('list_my_courses', { limit: 1, cursor: page.nextCursor })).text),
    );
    expect(second.nextCursor).toBeNull();
    expect(second.items[0].course.id).not.toBe(page.items[0].course.id);
  });
  it('ignores a supplied learner ID and returns an empty page for a peer', async () => {
    const peer = await w.actor();
    const result = await call('list_my_courses', { userId: learner.id }, peer);
    expect(JSON.parse(result.text)).toEqual({ items: [], nextCursor: null });
  });
  it('returns the same course as HTTP without launching it', async () => {
    const result = await call('get_course', { courseId });
    const course = MyCourse.parse(JSON.parse(result.text));
    expect(course).toEqual((await learner.call('get', '/me/courses/' + courseId)).body);
    expect(result.text).not.toContain('https://example.test/page');
    expect(
      (await w.db.select().from(schema.attempts)).filter(
        (row) => row.enrolmentId === course.enrolmentId,
      ),
    ).toHaveLength(0);
  });
  it.each(['get_course', 'get_my_progress'])(
    '%s refuses other learners and organisations',
    async (name) => {
      for (const org of [w.org, w.otherOrg]) {
        const peer = await w.actor([], org);
        const result = await call(name, { courseId, userId: learner.id }, peer);
        expect(result.failed).toBe(true);
        expect(result.text).not.toContain('example.test');
      }
    },
  );
  it.each(['get_course', 'get_my_progress'])('%s rejects an invalid course ID', async (name) => {
    const cases = name === 'get_course' ? [{}, { courseId: 'invalid' }] : [{ courseId: 'invalid' }];
    for (const args of cases) {
      expect((await call(name, args)).failed).toBe(true);
    }
  });
  it.each([{ limit: 101 }, { cursor: 'invalid' }])('refuses bad paging %j', async (args) => {
    expect((await call('list_my_courses', args)).failed).toBe(true);
  });
  it('summarises every visible course in one read without accepting learner overrides', async () => {
    const actor = await w.actor();
    const other = await w.actor([], w.otherOrg);
    await enrol(other);
    const read = async () => {
      const before = await w.db.select().from(schema.attempts).orderBy(schema.attempts.id);
      const result = await call('get_my_progress', { userId: other.id }, actor);
      expect(result.failed).toBe(false);
      const page = await actor.call('get', '/me/progress');
      expect(page.status).toBe(200);
      expect(JSON.parse(result.text)).toEqual(page.body);
      expect(await w.db.select().from(schema.attempts).orderBy(schema.attempts.id)).toEqual(before);
      return page.body;
    };
    expect(await read()).toEqual({ total: 0, notStarted: 0, inProgress: 0, completed: 0 });
    const id = await enrol(actor);
    await enrol(actor);
    expect(await read()).toEqual({ total: 2, notStarted: 2, inProgress: 0, completed: 0 });
    await actor.call('post', '/me/courses/' + id + '/launch');
    expect(await read()).toEqual({ total: 2, notStarted: 1, inProgress: 1, completed: 0 });
    const item = MyCourse.parse((await actor.call('get', '/me/courses/' + id)).body);
    await actor.call('post', '/me/attempts/' + item.attempt?.attemptId + '/complete');
    expect(await read()).toEqual({ total: 2, notStarted: 1, inProgress: 0, completed: 1 });
  });

  it('reports only progress and never changes the saved rows across the course lifecycle', async () => {
    const actor = await w.actor();
    const id = await enrol(actor);
    for (const state of ['not_started', 'in_progress', 'completed']) {
      if (state === 'in_progress') {
        await actor.call('post', '/me/courses/' + id + '/launch');
      }
      const path = '/me/courses/' + id;
      const course = MyCourse.parse((await actor.call('get', path)).body);
      const before = await w.db.select().from(schema.attempts);
      const result = await call('get_my_progress', { courseId: id }, actor);
      expect((await actor.call('get', '/me/progress?courseId=' + id)).body).toEqual(
        JSON.parse(result.text),
      );
      expect(JSON.parse(result.text)).toEqual({
        courseId: id,
        state,
        completedAt: course.completedAt,
        attempt: course.attempt,
      });
      expect(await w.db.select().from(schema.attempts)).toEqual(before);
      expect((await actor.call('get', path)).body).toEqual(course);
      if (state === 'in_progress') {
        await actor.call('post', '/me/attempts/' + course.attempt?.attemptId + '/complete');
      }
    }
    expect(w.logLines()).toContainEqual(
      expect.objectContaining({ tool: 'get_my_progress', status: 200 }),
    );
  });
});
