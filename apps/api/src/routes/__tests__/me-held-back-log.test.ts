import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { type Principal } from '../../auth/principal.js';
import { assignRequestId, type LogEntry } from '../../http/request-context.js';
import { createApi } from '../../http/route.js';
import { shortCache } from '../../overview/cache.js';
import { registerMeRoutes } from '../me.js';

const HELD_BACK = 'admin roles held back, two-step missing';
const WAITING: Principal = { ...PERSON, adminNeedsCode: 'local' };
const OTHER_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09';
const HOUR_MS = 3_600_000;

/** `/me` for one signed-in person at a time, with every domain line it writes. */
function meApp(clock: { now: number } = { now: 0 }) {
  const logged: LogEntry[] = [];
  let principal = PERSON;
  const app = express();
  app.use(assignRequestId);
  const api = createApi(
    app,
    (req) => signedInAs(principal)(req),
    (entry) => logged.push(entry),
  );
  registerMeRoutes(api, shortCache({ keepMs: HOUR_MS, maxEntries: 10, now: () => clock.now }));
  const me = (as: Principal) => {
    principal = as;
    return request(app).get('/me');
  };
  return { me, logged };
}

describe('GET /me when an admin role is held back for want of a one-time code', () => {
  it('answers as before: the line changes nothing in the answer', async () => {
    const res = await meApp().me(WAITING);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(WAITING);
  });

  it('writes one line with ids only, and not again while the same person keeps asking', async () => {
    const { me, logged } = meApp();
    const first = await me(WAITING);
    await me(WAITING);
    expect(logged).toEqual([
      {
        level: 'info',
        msg: HELD_BACK,
        signIn: 'local',
        reqId: first.headers['x-request-id'],
        userId: PERSON.id,
      },
    ]);
  });

  it('says when the person came through a school sign-in', async () => {
    const { me, logged } = meApp();
    await me({ ...PERSON, adminNeedsCode: 'school' });
    expect(logged).toMatchObject([{ msg: HELD_BACK, signIn: 'school' }]);
  });

  it('writes the line once for each person', async () => {
    const { me, logged } = meApp();
    await me(WAITING);
    await me({ ...WAITING, id: OTHER_ID });
    expect(logged.map((line) => line.userId)).toEqual([PERSON.id, OTHER_ID]);
  });

  it('writes it again once the quiet time is over', async () => {
    const clock = { now: 0 };
    const { me, logged } = meApp(clock);
    await me(WAITING);
    clock.now = HOUR_MS;
    await me(WAITING);
    expect(logged).toHaveLength(2);
  });

  it('writes nothing for a person whose roles are all in the answer', async () => {
    const { me, logged } = meApp();
    await me(PERSON);
    expect(logged).toEqual([]);
  });
});
