import { describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_ID,
  attemptProgress,
  COURSE_ID,
  LAUNCH_ID,
  launchAnswer,
  learningSummary,
  myCourse,
  playback,
  newerCourse,
  newerCourseSent,
} from '../../../test/learning';
import { itemAnswer, ITEMS, outline } from '../../../test/outline';
import type { ApiCallContext } from '../call';
import {
  confirmCompletion,
  launchCourse,
  launchItem,
  listMyCourses,
  readMyCourse,
  readMyOutline,
  readMyProfile,
  readMySummary,
  renewPlayback,
  reportProgress,
} from '../learning';

const BASE = 'http://api.test';

function api(body: unknown, status = 200) {
  const send = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
  const context: ApiCallContext = { token: 'abc', baseUrl: BASE, fetch: send };
  const sent = (): { url: string; method?: string; body?: unknown } => {
    const [url, init] = send.mock.calls[0] ?? [];
    return {
      url: String(url),
      method: init?.method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
  };
  return { send, context, sent };
}

describe('my courses', () => {
  it('asks for the first page with the page size', async () => {
    const { context, sent } = api({ items: [myCourse()], nextCursor: 'next' });
    const result = await listMyCourses(undefined, context);
    expect(sent()).toMatchObject({ url: `${BASE}/me/courses?limit=25`, method: 'GET' });
    expect(result).toMatchObject({ ok: true, data: { nextCursor: 'next' } });
  });

  it('asks for the page after a cursor', async () => {
    const { context, sent } = api({ items: [], nextCursor: null });
    await listMyCourses('abc123', context);
    expect(sent().url).toBe(`${BASE}/me/courses?cursor=abc123&limit=25`);
  });

  it('refuses an answer whose rows are not the agreed shape', async () => {
    const { context } = api({ items: [{ ...myCourse(), course: { id: 'x' } }], nextCursor: null });
    expect(await listMyCourses(undefined, context)).toMatchObject({
      ok: false,
      failure: { code: 'unexpected' },
    });
  });

  it('keeps the list when one course is of a type it does not know', async () => {
    const { context } = api({ items: [newerCourseSent(), myCourse()], nextCursor: null });
    expect(await listMyCourses(undefined, context)).toEqual({
      ok: true,
      data: { items: [newerCourse(), myCourse()], nextCursor: null },
    });
  });

  it('still refuses a type it knows with details it does not', async () => {
    const course = { ...myCourse().course, completion: { rule: 'heard_share' } };
    const { context } = api({ items: [{ ...myCourse(), course }], nextCursor: null });
    expect(await listMyCourses(undefined, context)).toMatchObject({ ok: false });
  });
});

it('reads what my courses add up to in one call, with no person in the address', async () => {
  const { context, sent } = api(learningSummary());
  expect(await readMySummary(context)).toEqual({ ok: true, data: learningSummary() });
  expect(sent()).toMatchObject({ url: `${BASE}/me/progress/summary`, method: 'GET' });
});

it('reads my own profile, with no person in the address', async () => {
  const { context, sent } = api({
    userId: COURSE_ID,
    teams: [],
    skills: [],
    weaknesses: [],
    updatedAt: '2026-12-21T16:48:31.392Z',
  });
  expect(await readMyProfile(context)).toMatchObject({ ok: true, data: { skills: [] } });
  expect(sent()).toMatchObject({ url: `${BASE}/me/profile`, method: 'GET' });
});

describe('one of my courses', () => {
  it('reads a course of a type it does not know, and again in the browser', async () => {
    const first = await readMyCourse(COURSE_ID, api(newerCourseSent()).context);
    expect(first).toEqual({ ok: true, data: newerCourse() });
    // The browser reads what the web server passes on, with the same shape.
    const again = await readMyCourse(COURSE_ID, api(newerCourse()).context);
    expect(again).toEqual(first);
  });

  it('reads the course with a GET, which starts and completes nothing', async () => {
    const { context, sent } = api(myCourse());
    const result = await readMyCourse(COURSE_ID, context);
    expect(sent()).toEqual({
      url: `${BASE}/me/courses/${COURSE_ID}`,
      method: 'GET',
      body: undefined,
    });
    expect(result).toMatchObject({ ok: true, data: { state: 'not_started' } });
  });

  it.each(['not-an-id', '../attempts', `${COURSE_ID}/launch`, ''])(
    'says "not found" for the id %j without calling the API',
    async (id) => {
      const { context, send } = api(myCourse());
      expect(await readMyCourse(id, context)).toMatchObject({
        ok: false,
        failure: { code: 'not_found', status: 404 },
      });
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('refuses an answer that is not the agreed shape', async () => {
    const { context } = api({ ...myCourse(), state: 'finished' });
    expect(await readMyCourse(COURSE_ID, context)).toMatchObject({
      ok: false,
      failure: { code: 'unexpected' },
    });
  });
});

describe('a course made of modules', () => {
  it('reads what it is made of with a GET', async () => {
    const { context, sent } = api(outline());
    expect(await readMyOutline(COURSE_ID, context)).toEqual({ ok: true, data: outline() });
    expect(sent()).toMatchObject({ url: `${BASE}/me/courses/${COURSE_ID}/outline`, method: 'GET' });
  });

  it('keeps the other items when one is of a type a newer API has', async () => {
    const [first] = outline().modules;
    const newer = { ...first!.items[0], kind: 'podcast', completion: { rule: 'heard' } };
    const modules = [{ ...first, items: [...first!.items, newer] }];
    const result = await readMyOutline(COURSE_ID, api({ ...outline(), modules }).context);
    const read = result.ok ? result.data.modules[0]?.items : [];
    expect(read?.map(({ kind }) => kind)).toEqual(['link', 'video', 'other']);
    // The browser reads what the web server passes on, with the same shape.
    const again = await readMyOutline(COURSE_ID, api(result.ok ? result.data : null).context);
    expect(again).toEqual(result);
  });

  it('launches one item of it', async () => {
    const { context, sent } = api(itemAnswer());
    expect(await launchItem(COURSE_ID, ITEMS.game, context)).toMatchObject({ ok: true });
    expect(sent()).toEqual({
      url: `${BASE}/me/courses/${COURSE_ID}/items/${ITEMS.game}/launch`,
      method: 'POST',
      body: undefined,
    });
  });

  it.each([
    ['../x', ITEMS.game],
    [COURSE_ID, '../x'],
  ])('calls nothing for the ids %j and %j', async (courseId, itemId) => {
    const { context, send } = api(itemAnswer());
    expect(await launchItem(courseId, itemId, context)).toMatchObject({
      failure: { code: 'not_found' },
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('launch', () => {
  it('posts to the course and hands back what to open', async () => {
    const { context, sent } = api(launchAnswer());
    const result = await launchCourse(COURSE_ID, context);
    expect(sent()).toEqual({
      url: `${BASE}/me/courses/${COURSE_ID}/launch`,
      method: 'POST',
      body: undefined,
    });
    expect(result).toMatchObject({ ok: true, data: { content: { kind: 'video' } } });
  });

  it.each(['not-an-id', '../attempts', `${COURSE_ID}/x`, ''])(
    'says "not found" for the id %j without calling the API',
    async (id) => {
      const { context, send } = api(launchAnswer());
      expect(await launchCourse(id, context)).toEqual({
        ok: false,
        failure: { code: 'not_found', status: 404, requestId: null },
      });
      expect(send).not.toHaveBeenCalled();
    },
  );
});

describe('a progress report', () => {
  it('posts the position and the running total, and hands back the server state', async () => {
    const { context, sent } = api(attemptProgress({ progress: 0.4 }));
    const result = await reportProgress(
      ATTEMPT_ID,
      { launchId: LAUNCH_ID, positionSeconds: 12.5, watchedSeconds: 40 },
      context,
    );
    expect(sent()).toEqual({
      url: `${BASE}/me/attempts/${ATTEMPT_ID}/progress`,
      method: 'POST',
      body: { launchId: LAUNCH_ID, positionSeconds: 12.5, watchedSeconds: 40 },
    });
    expect(result).toMatchObject({ ok: true, data: { progress: 0.4 } });
  });

  it('never sends a claim of progress or completion', async () => {
    const { context, sent } = api(attemptProgress());
    const sneaky = {
      launchId: LAUNCH_ID,
      positionSeconds: 1,
      watchedSeconds: 2,
      progress: 1,
      completedAt: 'now',
    };
    await reportProgress(ATTEMPT_ID, sneaky, context);
    expect(sent().body).toEqual({ launchId: LAUNCH_ID, positionSeconds: 1, watchedSeconds: 2 });
  });

  it.each([
    { positionSeconds: 1, watchedSeconds: 1 },
    { launchId: 'nope', positionSeconds: 1, watchedSeconds: 1 },
    { launchId: LAUNCH_ID, positionSeconds: -1, watchedSeconds: 0 },
    { positionSeconds: 0, watchedSeconds: Number.NaN },
    { positionSeconds: 0, watchedSeconds: 86_401 },
    { positionSeconds: 'x', watchedSeconds: 0 },
    null,
  ])('refuses the body %j without calling the API', async (body) => {
    const { context, send } = api(attemptProgress());
    expect(await reportProgress(ATTEMPT_ID, body, context)).toMatchObject({
      ok: false,
      failure: { code: 'validation_failed', status: 400 },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('says "not found" for a bad attempt id without calling the API', async () => {
    const { context, send } = api(attemptProgress());
    const result = await reportProgress(
      'nope',
      { launchId: LAUNCH_ID, positionSeconds: 0, watchedSeconds: 0 },
      context,
    );
    expect(result).toMatchObject({ ok: false, failure: { code: 'not_found' } });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('confirming completion', () => {
  it('posts to the attempt with no body', async () => {
    const { context, sent } = api(attemptProgress({ completedAt: '2026-12-21T10:00:00.000Z' }));
    const result = await confirmCompletion(ATTEMPT_ID, context);
    expect(sent()).toEqual({
      url: `${BASE}/me/attempts/${ATTEMPT_ID}/complete`,
      method: 'POST',
      body: undefined,
    });
    expect(result).toMatchObject({ ok: true, data: { completedAt: '2026-12-21T10:00:00.000Z' } });
  });

  it('says "not found" for a bad attempt id without calling the API', async () => {
    const { context, send } = api(attemptProgress());
    expect(await confirmCompletion('../x', context)).toMatchObject({
      ok: false,
      failure: { code: 'not_found' },
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('a new address for an uploaded video', () => {
  it('names the player that asks, and nothing else the browser sent', async () => {
    const { context, sent } = api(playback());
    const body = { launchId: LAUNCH_ID, userId: 'someone-else' };
    expect(await renewPlayback(ATTEMPT_ID, body, context)).toEqual({ ok: true, data: playback() });
    expect(sent()).toEqual({
      url: `${BASE}/me/attempts/${ATTEMPT_ID}/playback`,
      method: 'POST',
      body: { launchId: LAUNCH_ID },
    });
  });

  it.each<[string, string, unknown, string]>([
    ['an attempt that is no id', '../me', { launchId: LAUNCH_ID }, 'not_found'],
    ['no launch', ATTEMPT_ID, {}, 'validation_failed'],
    ['no body', ATTEMPT_ID, undefined, 'validation_failed'],
  ])('asks nothing of the API for %s', async (_name, attemptId, body, code) => {
    const { context, send } = api(playback());
    expect(await renewPlayback(attemptId, body, context)).toMatchObject({ failure: { code } });
    expect(send).not.toHaveBeenCalled();
  });
});
