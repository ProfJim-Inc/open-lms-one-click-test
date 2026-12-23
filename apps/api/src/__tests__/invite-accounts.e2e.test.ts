import { type Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErrorBody,
  INVITE_ACCEPTED,
  InviteOpenResponse,
  InvitesResponse,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, type OpenTestDb } from '@open-lms/db/testing';
import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { createApp } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { ensureFirstAdmin } from '../first-admin.js';
import { logTo } from '../http/request-context.js';
import { startInvites } from '../invites/start.js';
import { startFakeKeycloak, type FakeKeycloak } from '../sign-in-accounts/__tests__/fake-server.js';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from './identity-provider.js';
import { type Line } from './logged-app.js';

const WEB = 'http://lms.test';
const EMAIL = 'grace.accounts@example.com';
const PASSWORD = 'correct horse battery';
const ADMIN_EMAIL = 'ada.admin@example.com';
const ADMIN_PASSWORD = 'an admin chose this one';
/** Bodies the password route refuses, each with text of its own to look for in the log. */
const REFUSED_BODIES = [
  JSON.stringify({ password: 'shrt-pw' }),
  JSON.stringify({ password: `too-long-${'x'.repeat(130)}` }),
  JSON.stringify({ password: ['in-a-list-pw'] }),
  JSON.stringify({ password: PASSWORD, extra: 'not-in-the-shape' }),
  '{"password":"cut-off-json-pw',
  // The parser's own message quotes the text around a fault like this one.
  '{"password":bare-word-pw}',
];
const REFUSED_TEXT = [
  'shrt-pw',
  'too-long-',
  'in-a-list-pw',
  'not-in-the-shape',
  'cut-off-json-pw',
  'bare-word',
];

// The whole app, started from its settings as a real install is, with signed tokens, the real
// tables and a sign-in server on this machine: one invited person, from the invite to signed in.
describe('an invite that makes the sign-in account, end to end', () => {
  let idp: FakeIdentityProvider;
  let keycloak: FakeKeycloak;
  let t: OpenTestDb;
  let server: Express;
  let lines: () => Line[];
  let owner: string;
  let personId = '';
  let token = '';
  const links: string[] = [];

  const asOwner = () => ({ authorization: `Bearer ${owner}` });
  const open = () => request(server).get(`/invites/open/${token}`);
  const choose = (password: string) =>
    request(server).post(`/invites/open/${token}/password`).send({ password });
  const account = () => keycloak.userOf(EMAIL);

  beforeAll(async () => {
    idp = await startIdentityProvider();
    keycloak = await startFakeKeycloak();
    t = await openTestDb();
    const capture = captureLogs();
    const logger = createLogger({ service: 'api', destination: capture.stream });
    lines = capture.lines;
    const log = logTo(logger);
    // No realm is given: it is read from the issuer the API already checks sign-ins against.
    const invites = startInvites(
      {
        NODE_ENV: 'test',
        LMS_WEB_URL: WEB,
        OIDC_ISSUER: ISSUER,
        SIGN_IN_ACCOUNTS_URL: keycloak.settings.baseUrl,
        SIGN_IN_ACCOUNTS_CLIENT_ID: keycloak.settings.clientId,
        SIGN_IN_ACCOUNTS_CLIENT_SECRET: keycloak.settings.clientSecret,
      },
      log,
    );
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims, log));
    server = createApp({ db: t.db, authenticate, logger, invites });
    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' }, () => undefined);
    owner = await idp.token({
      sub: 'owner-subject',
      email: 'owner@example.test',
      amr: ['pwd', 'otp'],
    });
  });

  // An install that asks admins for a one-time code. The admins here sign in with one.
  beforeEach(() => vi.stubEnv('REQUIRE_ADMIN_MFA', 'true'));
  afterEach(() => vi.unstubAllEnvs());

  afterAll(async () => {
    await idp.close();
    await keycloak.close();
    await t.close();
  });

  it('an admin invites someone, and the sign-in server gets their account, without a password', async () => {
    const res = await request(server)
      .post('/invites')
      .set(asOwner())
      .send({ emails: [EMAIL], role: 'author' });

    expect(res.status).toBe(200);
    expect(res.body.makesAccounts).toBe(true);
    const [result] = InvitesResponse.parse(res.body).results;
    expect(result).toMatchObject({ email: EMAIL, outcome: 'invited', mail: 'not_configured' });
    personId = result.personId ?? '';
    token = result.link?.replace(`${WEB}/invite/`, '') ?? '';
    links.push(token);
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(account()).toMatchObject({
      username: EMAIL,
      email: EMAIL,
      emailVerified: true,
      enabled: true,
      credentials: [],
    });
  });

  it('the page behind the link is told the account needs a password', async () => {
    const res = await open();

    expect(res.status).toBe(200);
    expect(InviteOpenResponse.parse(res.body)).toMatchObject({
      email: EMAIL,
      landing: '/admin',
      account: 'needs_password',
    });
  });

  it('the invited person chooses their password through the link, without a sign-in', async () => {
    const res = await choose(PASSWORD);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ account: 'ready' });
    expect(account()?.credentials).toEqual([
      { type: 'password', value: PASSWORD, temporary: false },
    ]);
  });

  it('the page is then told the account is ready, and the link sets no second password', async () => {
    const again = await choose('a password someone else chose');

    expect((await open()).body.account).toBe('ready');
    expect(again.status).toBe(409);
    expect(ErrorBody.parse(again.body).error.details).toEqual([
      { path: 'account', message: 'ready' },
    ]);
    expect(account()?.credentials).toMatchObject([{ value: PASSWORD }]);
  });

  it('sending the invite again leaves the account and its password as they are', async () => {
    await t.db.update(schema.personInvites).set({ lastSentAt: new Date(Date.now() - 2 * 60_000) });

    const res = await request(server).post(`/people/${personId}/invite/resend`).set(asOwner());

    expect(res.status).toBe(200);
    expect(res.body.makesAccounts).toBe(true);
    token = (res.body.link as string).replace(`${WEB}/invite/`, '');
    links.push(token);
    expect(keycloak.users.filter((user) => user.email === EMAIL)).toHaveLength(1);
    expect(account()?.credentials).toMatchObject([{ value: PASSWORD }]);
    expect((await open()).body.account).toBe('ready');
  });

  it('their first sign-in accepts the invite and gives them their role', async () => {
    const theirs = await idp.token({ sub: account()?.id, email: EMAIL });

    const me = await request(server)
      .get('/me')
      .set({ authorization: `Bearer ${theirs}` });

    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ id: personId, email: EMAIL, roles: ['author'] });
    const [invite] = await t.db.select().from(schema.personInvites);
    expect(invite.acceptedAt).toBeInstanceOf(Date);
  });

  it('after that the link says it was accepted, and sets nothing', async () => {
    const opened = await open();
    const chosen = await choose('one more password');

    for (const res of [opened, chosen]) {
      expect(res.status).toBe(404);
      expect(ErrorBody.parse(res.body).error.details).toEqual([INVITE_ACCEPTED]);
    }
    expect(account()?.credentials).toMatchObject([{ value: PASSWORD }]);
  });

  it('an invited admin gets the role that asks for a one-time code, before any password', async () => {
    const res = await request(server)
      .post('/invites')
      .set(asOwner())
      .send({ emails: [ADMIN_EMAIL], role: 'admin' });
    const [result] = InvitesResponse.parse(res.body).results;
    const adminLink = result.link?.replace(`${WEB}/invite/`, '') ?? '';
    links.push(adminLink);
    const invited = structuredClone(keycloak.userOf(ADMIN_EMAIL));

    const opened = await request(server).get(`/invites/open/${adminLink}`);
    const chosen = await request(server)
      .post(`/invites/open/${adminLink}/password`)
      .send({ password: ADMIN_PASSWORD });

    expect(invited).toMatchObject({ roles: ['default-roles-lms', 'lms-admin'], credentials: [] });
    expect(opened.body).toMatchObject({ landing: '/admin', account: 'needs_password' });
    expect(chosen.body).toEqual({ account: 'ready' });
    expect(keycloak.userOf(ADMIN_EMAIL)).toMatchObject({
      roles: ['default-roles-lms', 'lms-admin'],
      credentials: [{ type: 'password', value: ADMIN_PASSWORD, temporary: false }],
    });
    expect(keycloak.userOf(EMAIL)?.roles).toEqual(['default-roles-lms']);
  });

  it('the admin signs in and holds their role', async () => {
    const theirs = await idp.token({
      sub: keycloak.userOf(ADMIN_EMAIL)?.id,
      email: ADMIN_EMAIL,
      amr: ['pwd', 'otp'],
    });

    const me = await request(server)
      .get('/me')
      .set({ authorization: `Bearer ${theirs}` });

    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: ADMIN_EMAIL, roles: ['admin'] });
  });

  it('refuses a body of the wrong shape without keeping any of it', async () => {
    const waiting = await request(server)
      .post('/invites')
      .set(asOwner())
      .send({ emails: ['refused.bodies@example.com'] });
    const link = InvitesResponse.parse(waiting.body).results[0].link ?? '';
    const path = `/invites/open/${link.replace(`${WEB}/invite/`, '')}/password`;
    links.push(path.split('/')[3]);

    const statuses = [];
    for (const body of REFUSED_BODIES) {
      const res = await request(server)
        .post(path)
        .set('content-type', 'application/json')
        .send(body);
      statuses.push(res.status);
      expect(JSON.stringify(res.body)).not.toMatch(new RegExp(REFUSED_TEXT.join('|')));
    }

    expect(statuses).toEqual(REFUSED_BODIES.map(() => 400));
    expect(keycloak.userOf('refused.bodies@example.com')?.credentials).toEqual([]);
  });

  it('logged each step by ids, and never an address, a link, a password or the secret', () => {
    const all = lines();
    const messages = all.map((line) => line.msg);

    for (const msg of [
      'invite accounts are on',
      'invite account created',
      'invite account role given',
      'invite created',
      'invite opened',
      'invite password set',
      'invite password refused',
      'invite account exists',
      'invite resent',
      'invite accepted',
      'invite opened after it was accepted',
    ]) {
      expect(messages).toContain(msg);
    }
    expect(all.find((line) => line.msg === 'invite password set')).toMatchObject({ personId });
    const written = JSON.stringify(all);
    // Each refused body did reach the log, as a request line: what is checked below is not empty.
    const refused = all.filter(
      (line) => line.route === '/invites/open/:token/password' && line.status === 400,
    );
    expect(refused).toHaveLength(REFUSED_BODIES.length);
    expect(links).toHaveLength(4);
    const kept = [EMAIL, ADMIN_EMAIL, PASSWORD, ADMIN_PASSWORD, ...links, ...REFUSED_TEXT];
    for (const secret of [...kept, keycloak.settings.clientSecret, 'fake-token']) {
      expect(written).not.toContain(secret);
    }
    expect(written).not.toContain(`${WEB}/invite`);
  });
});
