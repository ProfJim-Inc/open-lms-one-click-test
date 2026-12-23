import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEAL,
  DOC,
  RESULT_URL,
  domainLines,
  launchApp,
  loggedApp,
  type Line,
} from '../../__tests__/logged-app.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import {
  AE_SKILLS,
  seedAccountExecutive,
  type SeededLearner,
} from '../../modules/profile/__tests__/seed-learner.js';

const ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const LEARNER = { email: 'riya.walkthrough@example.test', displayName: 'Riya Walkthrough' };
const ADMIN = { email: 'sam.admin@example.test', displayName: 'Sam Admin' };

let t: OpenTestDb;
let signIn: SignIn;
let ae: SeededLearner;
let learner: Caller;
let admin: Caller;

async function named(userId: string, person: typeof LEARNER) {
  await t.db.update(schema.users).set(person).where(eq(schema.users.id, userId));
}

const as = (caller: Caller) => ({ authorization: `Bearer ${caller.token}` });

/** Profile read, policy PUT, consent PUT and a packet build, all into one captured logger. */
async function walkthrough(): Promise<Line[]> {
  const { app, logger, lines } = loggedApp({ db: t.db, authenticate: signIn.authenticate });
  await request(app).get('/me/profile').set(as(learner)).expect(200);
  await request(app)
    .put(`/admin/items/${ITEM}/context-policy`)
    .set(as(admin))
    .send({ allowedFields: ['role', 'team', 'skills', 'deals', 'docs'] })
    .expect(200);
  await request(app)
    .put('/me/consents/crm')
    .set(as(learner))
    .send({ granted: true, noticeVersion: 'v1' })
    .expect(200);
  await request(launchApp(t.db, signIn.authenticate, logger))
    .post('/test/launch')
    .set(as(learner))
    .send({ itemId: ITEM, installMode: 'connected' })
    .expect(200);
  return lines();
}

/** A 404 profile, a 403 policy PUT and an outdated consent, each sent with names and emails. */
async function refusals(): Promise<Line[]> {
  const { app, lines } = loggedApp({ db: t.db, authenticate: signIn.authenticate });
  await request(app).get(`/admin/learners/${UNKNOWN_ID}/profile`).set(as(admin)).expect(404);
  await request(app)
    .put(`/admin/items/${ITEM}/context-policy`)
    .query({ who: LEARNER.email })
    .set(as(learner))
    .send({ allowedFields: ['deals'], note: LEARNER.displayName })
    .expect(403);
  await request(app)
    .put('/me/consents/crm')
    .set(as(learner))
    .send({ granted: true, noticeVersion: ADMIN.email })
    .expect(409);
  return lines();
}

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  const org = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, org);
  await named(ae.userId, LEARNER);
  learner = { userId: ae.userId, token: await signIn.tokenFor(ae.userId) };
  admin = await signIn.caller(org, 'admin');
  await named(admin.userId, ADMIN);
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

describe('the logs of a full walkthrough', () => {
  it('hold one line per domain event', async () => {
    const messages = domainLines(await walkthrough()).map((line) => line.msg);

    expect(messages).toEqual([
      'learner profile read',
      'context policy saved',
      'consent recorded',
      'context packet built',
    ]);
  });

  it('hold one line per refusal', async () => {
    const messages = domainLines(await refusals()).map((line) => line.msg);

    expect(messages).toEqual(['learner profile refused', 'access refused', 'consent refused']);
  });

  it('hold no email, name, skill, team, job role, record title or URL', async () => {
    const logs = JSON.stringify([...(await walkthrough()), ...(await refusals())]);
    const leaks = [
      ...Object.values(LEARNER),
      ...Object.values(ADMIN),
      ...AE_SKILLS.map((skill) => skill.name),
      ...ae.teams.map((team) => team.name),
      ae.jobRole.name,
      DEAL.title,
      DEAL.url,
      DOC.title,
      RESULT_URL,
      'example.test',
      'http',
    ];

    expect(leaks.filter((leak) => logs.includes(leak))).toEqual([]);
  });
});
