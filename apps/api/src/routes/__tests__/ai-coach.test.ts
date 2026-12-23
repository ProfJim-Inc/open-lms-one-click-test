import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AiCoach, AiCoachPicture, ErrorBody } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import { auditAbout, seedPrincipal } from '../../__tests__/people.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { registerAiCoachRoutes } from '../ai-coach.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PICTURE = { contentType: 'image/png', data: PNG.toString('base64') };
const UNCHANGED = { isOn: true, name: null, url: null, picture: null };
const COACH = { isOn: true, name: 'Ada', url: 'https://coach.example.org/i/1' };

let t: OpenTestDb;
let org: string;
let admin: Principal;
let learner: Principal;
let otherAdmin: Principal;

const as = (principal: Principal) =>
  request(testApp((api) => registerAiCoachRoutes(api, () => t.db), signedInAs(principal)).app);
const save = (principal: Principal, body: object) =>
  as(principal).put('/admin/ai-coach').send(body);
const savePicture = (principal: Principal, body: object = PICTURE) =>
  as(principal).put('/admin/ai-coach/picture').send(body);
const removePicture = (principal: Principal) => as(principal).delete('/admin/ai-coach/picture');
const coachOf = async (principal: Principal) =>
  AiCoach.parse((await as(principal).get('/me/ai-coach')).body);
const pictureOf = (principal: Principal) => as(principal).get('/me/ai-coach/picture');

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
  learner = await seedPrincipal(t, org);
  otherAdmin = await seedPrincipal(t, await seedOrganisation(t.db), 'admin');
});
afterAll(() => t.close());

describe('the coach of an organisation', () => {
  it('is on, and otherwise what the install has, until an admin changes it', async () => {
    expect(await coachOf(learner)).toEqual(UNCHANGED);
    expect((await pictureOf(learner)).status).toBe(404);
  });

  it('is read back by a learner as the admin set it', async () => {
    expect((await save(admin, { ...COACH, name: '  Ada ' })).status).toBe(200);
    expect(await coachOf(learner)).toEqual({ ...COACH, picture: null });
  });

  it('keeps its picture when the rest changes, and the rest when the picture does', async () => {
    expect((await savePicture(admin)).status).toBe(200);
    await save(admin, { ...COACH, isOn: false });
    const coach = await coachOf(learner);
    expect(coach).toEqual({ ...COACH, isOn: false, picture: { version: expect.any(String) } });
    const picture = AiCoachPicture.parse((await pictureOf(learner)).body);
    expect(picture).toEqual({ version: coach.picture?.version, ...PICTURE });
    await savePicture(admin);
    expect((await coachOf(learner)).picture).not.toEqual(coach.picture);
    expect((await removePicture(admin)).body).toEqual({ ...COACH, isOn: false, picture: null });
    expect((await removePicture(admin)).status).toBe(200);
  });

  it('belongs to one organisation', async () => {
    const before = await coachOf(learner);
    expect(await coachOf(otherAdmin)).toEqual(UNCHANGED);
    await save(otherAdmin, { isOn: true, name: 'Other', url: null });
    expect(await coachOf(learner)).toEqual(before);
  });

  it('records what changed by name, and nothing for a save or removal that changed nothing', async () => {
    await save(admin, COACH);
    await save(admin, COACH);
    const recorded = await auditAbout(t, org);
    expect(recorded.map(({ action, details }) => [action, details])).toEqual([
      ['ai_coach.changed', { changed: ['coachName', 'coachLink'] }],
      ['ai_coach.changed', { changed: ['coachPicture'] }],
      ['ai_coach.changed', { changed: ['coachOn'] }],
      ['ai_coach.changed', { changed: ['coachPicture'] }],
      ['ai_coach.changed', { changed: ['coachPicture'] }],
      ['ai_coach.changed', { changed: ['coachOn'] }],
    ]);
    expect(JSON.stringify(recorded)).not.toContain('coach.example.org');
  });
});

describe('what is refused', () => {
  it.each([
    'http://coach.example.org',
    'javascript:alert(1)',
    'https://me:secret@coach.example.org',
    '/coach',
    '',
  ])('the address "%s"', async (url) => {
    const before = await coachOf(learner);
    const answer = await save(admin, { ...COACH, url });
    expect(answer.status).toBe(400);
    expect(ErrorBody.parse(answer.body).error.code).toBe('validation_failed');
    expect(await coachOf(learner)).toEqual(before);
  });

  it('a name that is empty or too long, and a file that is no picture', async () => {
    expect((await save(admin, { ...COACH, name: '  ' })).status).toBe(400);
    expect((await save(admin, { ...COACH, name: 'a'.repeat(61) })).status).toBe(400);
    const text = { contentType: 'image/png', data: Buffer.from('<svg/>').toString('base64') };
    expect((await savePicture(admin, text)).status).toBe(400);
  });

  it('every change by a learner', async () => {
    const answers = [
      await save(learner, COACH),
      await savePicture(learner),
      await removePicture(learner),
    ];
    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403]);
  });
});
