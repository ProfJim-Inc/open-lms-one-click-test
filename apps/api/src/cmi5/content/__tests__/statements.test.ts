import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody } from '@open-lms/contracts';
import { cmi5 } from '@open-lms/standards';
import { openPlayerWorld, type PlayerWorld } from '../../../scorm/__tests__/player-world.js';
import { COMPLETED, PASSED, seat, start } from '../../__tests__/cmi5-world.js';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;

describe('statements from content', () => {
  it('can be put with their id in the address, and read back as they are kept', async () => {
    const au = await start(w, await seat(w));
    const { id, ...said } = au.says('initialized');
    const query = { statementId: id };
    expect((await au.send('put', 'statements', { query, body: said })).status).toBe(204);
    const read = await au.send('get', 'statements', { query });
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({
      id,
      verb: { id: cmi5.CMI5_VERBS.initialized },
      authority: { account: { homePage: 'https://lms.example.org' } },
      version: '1.0.0',
      stored: expect.any(String) as string,
    });
    expect(read.headers['x-experience-api-consistent-through']).toBeDefined();
    const other = { query: { statementId: randomUUID() } };
    expect((await au.send('put', 'statements', { ...other, body: { ...said, id } })).status).toBe(
      400,
    );
    expect((await au.send('get', 'statements', other)).status).toBe(404);
    expect((await au.send('get', 'statements')).status).toBe(400);
  });

  it('are kept once when they are sent again, and refused when the same id says more', async () => {
    const au = await start(w, await seat(w));
    const batch = [au.says('initialized'), au.says('completed', COMPLETED)];
    expect((await au.post(...batch)).status).toBe(200);
    const again = await au.post(batch[0], { ...batch[1], id: batch[1].id.toUpperCase() });
    expect(again.status).toBe(200);
    const changed = await au.post({ ...batch[1], result: PASSED });
    expect(changed.status).toBe(409);
  });

  it('cannot be read or repeated by another learner', async () => {
    const [mine, theirs] = [await start(w, await seat(w)), await start(w, await seat(w))];
    const said = mine.says('initialized');
    await mine.post(said);
    const read = await theirs.send('get', 'statements', { query: { statementId: said.id } });
    expect(read.status).toBe(404);
    expect((await theirs.post({ ...theirs.says('initialized'), id: said.id })).status).toBe(409);
    const forged = { ...theirs.says('initialized'), actor: said.actor };
    expect((await theirs.post(forged)).status).toBe(403);
  });

  it('are taken all or not at all, with the rule that was broken in the answer and the log', async () => {
    const au = await start(w, await seat(w));
    const batch = [au.says('initialized'), au.says('initialized')];
    const res = await au.post(...batch);
    expect(res.status).toBe(400);
    expect(errorOf(res).details?.[0]).toMatchObject({ path: 'statements[1]' });
    const query = { statementId: batch[0].id };
    expect((await au.send('get', 'statements', { query })).status).toBe(404);
    expect(w.contentLog).toContainEqual({
      level: 'warn',
      msg: 'cmi5 statements refused',
      attemptId: au.opened.attemptId,
      rules: ['duplicate-verb'],
    });
    expect((await au.post(batch[0])).status).toBe(200);
  });

  it('are refused when they are not xAPI, not JSON, or come with files', async () => {
    const au = await start(w, await seat(w));
    const said = au.says('initialized');
    expect((await au.send('post', 'statements', { body: { verb: 'x' } })).status).toBe(400);
    const headers = { 'content-type': 'multipart/mixed; boundary=x' };
    expect((await au.send('post', 'statements', { body: '--x--', headers })).status).toBe(400);
    const file = {
      usageType: 'https://example.org/certificate',
      display: { en: 'Certificate' },
      contentType: 'text/plain',
      length: 1,
      sha2: 'a'.repeat(64),
    };
    expect((await au.post({ ...said, attachments: [file] })).status).toBe(400);
  });

  it('can come many at a time', async () => {
    const au = await start(w, await seat(w));
    await au.post(au.says('initialized'));
    const allowed = Array.from({ length: 12 }, () => au.sawPage());
    const answers = await Promise.all(allowed.map((statement) => au.post(statement)));
    expect(answers.map(({ status }) => status)).toEqual(allowed.map(() => 200));
  });
});

describe('the xAPI endpoint', () => {
  it('needs the version header and a token, and says its version', async () => {
    const au = await start(w, await seat(w));
    const old = await au.send('get', 'statements', {
      headers: { 'x-experience-api-version': '0.9' },
    });
    expect(old.status).toBe(400);
    expect(old.headers['x-experience-api-version']).toBe('1.0.3');
    const nobody = await au.send('post', 'statements', {
      headers: { authorization: '' },
      body: [],
    });
    expect(nobody.status).toBe(401);
    const about = await request(w.content).get('/xapi/about');
    expect(about.body).toEqual({ version: ['1.0.3'] });
    expect((await request(w.content).get('/xapi/activities')).status).toBe(404);
  });

  it('tells a browser that content of another site may ask', async () => {
    const res = await request(w.content).options('/xapi/statements');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-allow-headers']).toContain('Authorization');
    expect(res.headers).not.toHaveProperty('access-control-allow-credentials');
  });
});
