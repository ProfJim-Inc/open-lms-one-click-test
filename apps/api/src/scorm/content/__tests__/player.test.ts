import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AttemptProgress, ErrorBody, MyCourse } from '@open-lms/contracts';
import { deactivate, startedAgo, stored } from '@open-lms/db/testing';
import {
  commit,
  openPlayerWorld,
  packageZip,
  play,
  playable,
  type Played,
  type PlayerWorld,
  sessionOf,
  upload,
} from '../../__tests__/player-world.js';
import { manifest12, manifest2004 } from '../../package/__tests__/packages.js';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;
const attemptOf = (played: Played) => stored.attempt(w.db, played.attemptId);
const DONE = { 'cmi.core.lesson_status': 'completed', 'cmi.core.score.raw': '90' };

describe('launching a SCORM course', () => {
  it('gives an address on the content origin that says nothing about who launched', async () => {
    const course = await playable(w);
    const res = await course.learner.call('post', `/me/courses/${course.courseId}/launch`);
    expect(res.body.content).toEqual({ kind: 'scorm' });
    expect(res.body.scorm.playerUrl).toMatch(/^https:\/\/content\.example\.test\/s\/[\w-]{43}\/$/);
    expect(res.body.scorm.scormVersion).toBe('1.2');
    expect(JSON.stringify(w.logLines())).not.toContain(new URL(res.body.scorm.playerUrl).pathname);
  });

  it('tells the page the learner, the settings and where the session stands', async () => {
    const course = await playable(w);
    const session = await sessionOf(w, await play(course));
    expect(session.body).toMatchObject({
      learner: { id: course.learner.id },
      settings: { scormVersion: '1.2', masteryScore: 80 },
      launchHref: 'index.html',
      stored: null,
      page: 1,
      finished: false,
      maxStateBytes: 20_000,
    });
  });
});

describe('what the content saves', () => {
  it('completes the course through the same rules for both versions', async () => {
    const first = await playable(w);
    const played12 = await play(first);
    const res = await commit(w, played12, 0, DONE, 'finish');
    expect(res.body).toEqual({ applied: 2, finished: true, completed: true });

    const second = await playable(w, packageZip([], manifest2004()));
    const played2004 = await play(second);
    // This package's own rule asks for a progress measure of at least 0.9.
    await commit(w, played2004, 0, { 'cmi.progress_measure': '0.5' });
    expect(await attemptOf(played2004)).toMatchObject({ progress: 0.5, completedAt: null });
    await commit(w, played2004, 1, { 'cmi.progress_measure': '0.95' }, 'finish');

    for (const [{ learner, courseId }, played] of [
      [first, played12],
      [second, played2004],
    ] as const) {
      expect(await attemptOf(played)).toMatchObject({ progress: 1, completedAt: expect.any(Date) });
      const mine = MyCourse.parse((await learner.call('get', `/me/courses/${courseId}`)).body);
      expect(mine.state).toBe('completed');
      expect(AttemptProgress.parse(mine.attempt).progress).toBe(1);
    }
  });

  it('is there again at the next launch, and after the page was loaded again', async () => {
    const course = await playable(w);
    const first = await play(course);
    await sessionOf(w, first);
    await commit(w, first, 0, { 'cmi.suspend_data': 'page=4', 'cmi.core.exit': 'suspend' });
    expect((await sessionOf(w, first)).body).toMatchObject({
      page: 2,
      stored: { suspendData: 'page=4' },
    });
    const second = await play(course);
    expect((await sessionOf(w, second)).body.stored).toMatchObject({ suspendData: 'page=4' });
    expect(second.attemptId).toBe(first.attemptId);
  });

  it('adds up the time of a page and of the one loaded after it', async () => {
    const played = await play(await playable(w));
    await startedAgo(w.db, played.attemptId, 3600);
    await sessionOf(w, played);
    await commit(w, played, 0, { 'cmi.core.session_time': '00:10:00' });
    await sessionOf(w, played);
    await commit(w, played, 0, { 'cmi.core.session_time': '00:02:00' });
    expect((await attemptOf(played)).timeSpentSeconds).toBe(720);
  });

  it('is not taken from a page that was loaded again since', async () => {
    const played = await play(await playable(w));
    await sessionOf(w, played);
    const before = { ...played };
    await sessionOf(w, played);
    expect(codeOf(await commit(w, before, 0, DONE))).toBe('launch_superseded');
  });

  it('is applied once when it is sent twice, and refused when something before it is missing', async () => {
    const played = await play(await playable(w));
    const values = { 'cmi.interactions.0.id': 'q1', 'cmi.core.lesson_location': 'p2' };
    await commit(w, played, 0, values);
    expect((await commit(w, played, 0, values)).body.applied).toBe(2);
    expect(codeOf(await commit(w, played, 5, values))).toBe('conflict');
  });

  it('ends with the session: a repeat of the last call is answered, a new one is not', async () => {
    const played = await play(await playable(w));
    await commit(w, played, 0, DONE, 'finish');
    expect((await commit(w, played, 0, DONE, 'finish')).body.finished).toBe(true);
    expect(codeOf(await commit(w, played, 2, { 'cmi.core.score.raw': '10' }))).toBe('conflict');
  });

  it('is refused beyond the limit on an attempt’s data, and what was saved stays', async () => {
    const played = await play(await playable(w, packageZip([], manifest2004())));
    await commit(w, played, 0, { 'cmi.location': 'p2', 'cmi.suspend_data': 'x'.repeat(20_000) });
    const large = { 'cmi.suspend_data': 'x'.repeat(40_000) };
    expect(codeOf(await commit(w, played, 2, large))).toBe('payload_too_large');
    expect((await commit(w, played, 2, { 'cmi.location': 'p3' })).body.applied).toBe(3);
    const { stored: kept } = (await sessionOf(w, played)).body as { stored: object };
    expect(kept).toMatchObject({ location: 'p3', suspendData: 'x'.repeat(20_000) });
  });

  it('is refused as a whole when it is not a commit', async () => {
    const played = await play(await playable(w));
    const send = (body: object) => request(w.content).post(`${played.path}commit`).send(body);
    expect((await send({})).status).toBe(400);
    expect((await send({ page: 0, from: -1, calls: [], end: 'commit' })).status).toBe(400);
    expect((await send({ page: 0, from: 0, calls: [], end: 'commit', score: 100 })).status).toBe(
      400,
    );
  });
});

describe('a player that may not go on', () => {
  it('stops when the course is opened in another tab: only the newest launch saves', async () => {
    const course = await playable(w);
    const old = await play(course);
    const current = await play(course);
    expect(codeOf(await commit(w, old, 0, DONE, 'finish'))).toBe('launch_superseded');
    expect(await attemptOf(current)).toMatchObject({ completedAt: null });
    expect((await commit(w, current, 0, DONE)).status).toBe(200);
  });

  it('stops when the course is unpublished, and files stop with it', async () => {
    const course = await playable(w);
    const played = await play(course);
    await w.author.call('post', `/courses/${course.courseId}/unpublish`);
    expect(codeOf(await commit(w, played, 0, DONE))).toBe('course_not_published');
    expect((await request(w.content).get(`${played.path}f/index.html`)).status).toBe(404);
  });

  it('stops when the person leaves', async () => {
    const course = await playable(w);
    const played = await play(course);
    await deactivate(w.db, course.learner.id);
    expect(codeOf(await sessionOf(w, played))).toBe('deactivated');
  });

  it('finds nothing at an address that is not a launch', async () => {
    const nowhere = { attemptId: '', host: 'content.example.test', page: 0 };
    const played = { ...nowhere, path: `/s/${'x'.repeat(43)}/` };
    expect((await sessionOf(w, played)).status).toBe(404);
    expect((await commit(w, played, 0, DONE)).status).toBe(404);
    expect((await sessionOf(w, { ...nowhere, path: '/s/short/' })).status).toBe(404);
  });
});

describe('replacing the package of a published course', () => {
  const v2 = packageZip([{ name: 'v2.txt', data: 'two' }]);
  const has = async (played: Played) =>
    (await request(w.content).get(`${played.path}f/v2.txt`)).status === 200;

  it('leaves an attempt with data on its package, in this session and the next', async () => {
    const course = await playable(w);
    const played = await play(course);
    await commit(w, played, 0, { 'cmi.core.lesson_location': 'p2' });
    await upload(w, course.courseId, v2);
    expect(await has(played)).toBe(false);
    expect((await commit(w, played, 1, DONE)).status).toBe(200);
    expect(await has(await play(course))).toBe(false);
  });

  it('gives the new package to whoever had saved nothing, and to a new attempt', async () => {
    const course = await playable(w);
    await play(course);
    await upload(w, course.courseId, v2);
    expect(await has(await play(course))).toBe(true);

    const next = await playable(w, packageZip([], manifest2004()));
    const over = await play(next);
    await commit(w, over, 0, { 'cmi.exit': 'normal', 'cmi.progress_measure': '1' }, 'finish');
    expect(await attemptOf(over)).toMatchObject({ completedAt: expect.any(Date) });
    await upload(w, next.courseId, packageZip([{ name: 'v2.txt', data: 'two' }], manifest12()));
    const again = await play(next);
    expect(await has(again)).toBe(true);
    expect(await attemptOf(again)).toMatchObject({ completedAt: expect.any(Date) });
  });
});
