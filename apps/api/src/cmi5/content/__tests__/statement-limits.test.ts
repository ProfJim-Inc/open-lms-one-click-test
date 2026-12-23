import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, MyCourse } from '@open-lms/contracts';
import { MAX_XAPI_STATEMENTS } from '@open-lms/db';
import {
  openPlayerWorld,
  type PlayerWorld,
  SETTINGS,
} from '../../../scorm/__tests__/player-world.js';
import { COMPLETED, seat, start } from '../../__tests__/cmi5-world.js';

const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;

/** A course that has begun, and what an attempt at it keeps. */
async function begun(w: PlayerWorld) {
  const at = await seat(w);
  const au = await start(w, at);
  await au.post(au.says('initialized'));
  const registration = au.opened.named('registration');
  /** Adds small statements until there is room for `room` more. */
  const leaveRoomFor = (room: number) =>
    w.db.execute(sql`insert into xapi_statements
      (organisation_id, id, registration_id, statement, stored_at)
      select ${w.org}, gen_random_uuid(), ${registration}, '{}', now()
      from generate_series(1, ${MAX_XAPI_STATEMENTS - room}::int - (
        select count(*)::int from xapi_statements where registration_id = ${registration}))`);
  const isKept = async ({ id }: { id: string }) =>
    (await au.send('get', 'statements', { query: { statementId: id } })).status === 200;
  const isDone = async () => {
    const { body } = await at.learner.call('get', `/me/courses/${at.courseId}`);
    return typeof MyCourse.parse(body).attempt?.completedAt === 'string';
  };
  return { au, leaveRoomFor, isKept, isDone };
}

describe('the number of statements an attempt may keep', () => {
  let w: PlayerWorld;
  beforeAll(async () => {
    w = await openPlayerWorld({ ...SETTINGS, maxStateBytes: 10_000_000 });
  });
  afterAll(() => w.close());

  it('holds for a batch, of which nothing is kept when it would go over', async () => {
    const { au, leaveRoomFor, isKept } = await begun(w);
    await leaveRoomFor(1);
    const [first, second] = [au.sawPage(), au.sawPage()];
    const refused = await au.post(first, second);
    expect(refused.status).toBe(413);
    expect(errorOf(refused).code).toBe('payload_too_large');
    expect(w.contentLog).toContainEqual({
      level: 'warn',
      msg: 'cmi5 statements refused',
      attemptId: au.opened.attemptId,
      rules: ['too-many-kept'],
    });
    expect([await isKept(first), await isKept(second)]).toEqual([false, false]);
    expect((await au.post(first)).status).toBe(200);
    expect((await au.post(second)).status).toBe(413);
  });

  it('refuses a completion with others that have no room, and takes it without them', async () => {
    const { au, leaveRoomFor, isKept, isDone } = await begun(w);
    await leaveRoomFor(0);
    const completed = au.says('completed', COMPLETED);
    const refused = await au.post(completed, au.sawPage());
    expect(refused.status).toBe(413);
    // What to leave out.
    expect(errorOf(refused).details?.[0]).toMatchObject({ path: 'statements[1]' });
    expect([await isKept(completed), await isDone()]).toEqual([false, false]);
    expect((await au.post(completed)).status).toBe(200);
    expect(await isDone()).toBe(true);
  });

  it('leaves the answer to a batch that is kept already as it was', async () => {
    const { au, leaveRoomFor, isDone } = await begun(w);
    await leaveRoomFor(1);
    const batch = [au.sawPage(), au.says('completed', COMPLETED)];
    expect((await au.post(...batch)).status).toBe(200);
    expect(await isDone()).toBe(true);
    expect((await au.post(...batch)).status).toBe(200);
    expect((await au.post(...batch, au.sawPage())).status).toBe(413);
  });
});

describe('the size of the statements an attempt may keep', () => {
  let w: PlayerWorld;
  beforeAll(async () => {
    w = await openPlayerWorld();
  });
  afterAll(() => w.close());

  it('holds for a batch, and leaves room to finish', async () => {
    const { au, isKept, isDone } = await begun(w);
    const long = () => ({
      ...au.sawPage(),
      result: { response: 'x'.repeat(SETTINGS.maxStateBytes / 2) },
    });
    const [first, second] = [long(), long()];
    expect((await au.post(first, second)).status).toBe(413);
    expect([await isKept(first), await isKept(second)]).toEqual([false, false]);
    expect((await au.post(first)).status).toBe(200);
    const huge = { ...long(), result: { response: 'x'.repeat(SETTINGS.maxStateBytes) } };
    expect((await au.post(huge)).status).toBe(413);
    expect((await au.post(au.says('completed', COMPLETED))).status).toBe(200);
    expect(await isDone()).toBe(true);
  });
});
