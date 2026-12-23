import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COURSE_KINDS, type CourseKind, LaunchResponse } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  COACH_CONTENT,
  LINK_CONTENT,
  ROLEPLAY_CONTENT,
  seedCourse,
  VIDEO_CONTENT,
} from '@open-lms/db/testing';
import { ltiOptions, testTool, TOOL, type TestTool } from '../../__tests__/lti-tool.js';
import { seat } from '../../cmi5/__tests__/cmi5-world.js';
import {
  openPlayerWorld,
  playable,
  type PlayerWorld,
  SETTINGS,
} from '../../scorm/__tests__/player-world.js';

let w: PlayerWorld;
let tool: TestTool;

beforeAll(async () => {
  tool = await testTool(() => w.server);
  w = await openPlayerWorld(SETTINGS, ltiOptions({ fetch: tool.fetch }));
});

afterAll(async () => {
  await w.close();
});

async function enrolledIn(content: object) {
  const learner = await w.actor();
  const courseId = await seedCourse(w.db, w.org, content);
  await w.db
    .insert(schema.enrolments)
    .values({ organisationId: w.org, userId: learner.id, courseId });
  return { learner, courseId };
}

async function toolCourse() {
  const admin = await w.actor(['it_admin']);
  const registered = await admin.call('post', '/admin/lti/tools', tool.registration());
  return enrolledIn({
    kind: 'lti',
    ltiToolId: (registered.body as { id: string }).id,
    contentUrl: `${TOOL}/launch`,
    completionRule: 'tool_reports',
  });
}

// Every kind is named here: a new one fails this file until someone says how it is launched.
const KINDS: Record<
  CourseKind,
  { opensHere: boolean; course: () => ReturnType<typeof enrolledIn> }
> = {
  link: { opensHere: true, course: () => enrolledIn(LINK_CONTENT) },
  video: { opensHere: true, course: () => enrolledIn(VIDEO_CONTENT) },
  scorm: { opensHere: true, course: () => playable(w) },
  cmi5: { opensHere: true, course: () => seat(w) },
  lti: { opensHere: true, course: toolCourse },
  coach: { opensHere: false, course: () => enrolledIn(COACH_CONTENT) },
  roleplay: { opensHere: false, course: () => enrolledIn(ROLEPLAY_CONTENT) },
};
const opening = (here: boolean) => COURSE_KINDS.filter((kind) => KINDS[kind].opensHere === here);

describe('POST /me/courses/:courseId/launch, for each kind of course', () => {
  it.each(opening(true))('opens a %s', async (kind) => {
    const { learner, courseId } = await KINDS[kind].course();

    const res = await learner.call('post', `/me/courses/${courseId}/launch`);

    expect(res.status).toBe(200);
    const launched = LaunchResponse.parse(res.body);
    expect(launched.content.kind).toBe(kind);
    expect(launched.scorm !== null).toBe(kind === 'scorm');
    expect(launched.cmi5 !== null).toBe(kind === 'cmi5');
    expect(launched.lti !== undefined).toBe(kind === 'lti');
  });

  it.each(opening(false))('leaves a %s to its own launch and starts nothing', async (kind) => {
    const { learner, courseId } = await KINDS[kind].course();

    const res = await learner.call('post', `/me/courses/${courseId}/launch`);

    expect(res.status).toBe(409);
    const mine = await learner.call('get', `/me/courses/${courseId}`);
    expect(mine.body).toMatchObject({ state: 'not_started', attempt: null });
  });
});
