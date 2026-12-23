import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErrorBody,
  INVITE_ACCEPTED,
  InviteOpenResponse,
  MailStatusResponse,
} from '@open-lms/contracts';
import {
  as,
  changeInvite,
  changeUser,
  GONE,
  inviteApp,
  invited,
  inviteRows,
  openInviteWorld,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { loadPrincipal } from '../../auth/principal.js';
import { type RouteInfo } from '../../http/route.js';
import { type InvitedPerson, type SignInAccounts } from '../../invites/accounts.js';
import { noMailer } from '../../mail/mailer.js';

let w: InviteWorld;

beforeAll(async () => {
  w = await openInviteWorld();
});

beforeEach(() => {
  vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
  w.logged.length = 0;
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  await w.close();
});

// No token is sent: whoever opens a link has not signed in yet.
const open = (token: string) => request(inviteApp(w)).get(`/invites/open/${token}`);
const errorOf = (body: unknown) => ErrorBody.parse(body).error;

describe('GET /invites/open/:token', () => {
  it('tells the page whose invite it is, without a sign-in', async () => {
    const first = await invited(w);

    const res = await open(first.token);

    expect(res.status).toBe(200);
    expect(InviteOpenResponse.parse(res.body)).toEqual(res.body);
    expect(res.body).toEqual({
      organisationName: w.orgName,
      email: first.email,
      landing: '/',
      account: 'none',
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('lands someone invited with a role in the admin area', async () => {
    const author = await invited(w, w.admin, { role: 'author' });

    expect((await open(author.token)).body.landing).toBe('/admin');
  });

  it('can be opened again: opening uses nothing up', async () => {
    const first = await invited(w);

    await open(first.token);

    expect((await open(first.token)).status).toBe(200);
  });

  it('answers the same 404 for every link that does not work', async () => {
    const ranOut = await invited(w);
    await changeInvite(w, ranOut.personId, { expiresAt: new Date(Date.now() - 1000) });
    const cancelled = await invited(w);
    await as(w).post(`/people/${cancelled.personId}/invite/cancel`);
    const used = await invited(w);
    await changeUser(w, used.personId, { status: 'active', externalId: crypto.randomUUID() });
    const tokens = [ranOut.token, cancelled.token, used.token, 'never-made', 'x'.repeat(200)];

    const answers = await Promise.all(tokens.map((token) => open(token)));

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect(errorOf(res.body)).toMatchObject({ code: 'not_found', message: GONE });
      expect(errorOf(res.body)).not.toHaveProperty('details');
    }
  });

  it('answers 400 for a token longer than any link holds', async () => {
    const res = await open('x'.repeat(201));

    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('validation_failed');
  });

  it('logs who opened which invite, and never the token', async () => {
    const first = await invited(w);
    w.logged.length = 0;

    await open(first.token);
    await open('never-made-token');

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toEqual([
      expect.objectContaining({
        level: 'info',
        msg: 'invite opened',
        personId: first.personId,
        inviteId: row.id,
      }),
    ]);
    const written = JSON.stringify(w.logged);
    expect(written).not.toContain(first.token);
    expect(written).not.toContain(first.tokenHash);
    expect(written).not.toContain(first.email);
  });
});

describe('the sign-in account GET /invites/open/:token tells the page', () => {
  /** Accounts that answer one state, and keep who they were asked about. */
  function accountsThatSay(state: 'none' | 'needs_password' | 'ready' | Error) {
    const asked: InvitedPerson[] = [];
    const accounts: SignInAccounts = {
      ensureFor: () => Promise.resolve(),
      firstPassword: {
        stateOf: (person) => {
          asked.push(person);
          return state instanceof Error ? Promise.reject(state) : Promise.resolve(state);
        },
        choose: () => Promise.reject(new Error('not asked here')),
      },
    };
    const openWith = (token: string) =>
      request(inviteApp(w, undefined, { accounts })).get(`/invites/open/${token}`);
    return { asked, openWith };
  }

  it('is none when the accounts say so, also after they were asked to make it', async () => {
    const first = await invited(w);
    const { asked, openWith } = accountsThatSay('none');

    const res = await openWith(first.token);

    expect(InviteOpenResponse.parse(res.body).account).toBe('none');
    expect(asked.map((person) => person.personId)).toEqual([first.personId, first.personId]);
  });

  it.each(['needs_password', 'ready'] as const)('is %s when the accounts say so', async (state) => {
    const first = await invited(w);
    const { asked, openWith } = accountsThatSay(state);

    const res = await openWith(first.token);

    expect(res.status).toBe(200);
    expect(InviteOpenResponse.parse(res.body)).toEqual({
      organisationName: w.orgName,
      email: first.email,
      landing: '/',
      account: state,
    });
    expect(asked).toEqual([
      {
        personId: first.personId,
        organisationId: w.org,
        email: first.email,
        secondStep: false,
      },
    ]);
  });

  it('asks about someone invited as an admin as one who needs the second step', async () => {
    const admin = await invited(w, w.itAdmin, { role: 'admin' });
    const { asked, openWith } = accountsThatSay('needs_password');

    await openWith(admin.token);

    expect(asked).toMatchObject([{ personId: admin.personId, secondStep: true }]);
  });

  it('is none on an install that makes no accounts', async () => {
    const first = await invited(w);
    const accounts: SignInAccounts = { ensureFor: () => Promise.resolve() };

    const res = await request(inviteApp(w, undefined, { accounts })).get(
      `/invites/open/${first.token}`,
    );

    expect(res.body.account).toBe('none');
  });

  it('still opens the page, as none, when the accounts cannot be asked, and logs it by ids', async () => {
    const first = await invited(w);
    const { openWith } = accountsThatSay(new Error(`no answer about ${first.email}`));
    w.logged.length = 0;

    const res = await openWith(first.token);

    const [row] = await inviteRows(w, first.personId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: first.email, account: 'none' });
    expect(w.logged).toContainEqual(
      expect.objectContaining({
        level: 'warn',
        msg: 'invite account check failed',
        personId: first.personId,
        inviteId: row.id,
      }),
    );
    expect(JSON.stringify(w.logged)).not.toContain(first.email);
  });

  it('asks nothing about a link that does not work', async () => {
    const { asked, openWith } = accountsThatSay('needs_password');

    const res = await openWith('never-made');

    expect(res.status).toBe(404);
    expect(asked).toEqual([]);
  });
});

describe('GET /invites/open/:token for an invite that was accepted', () => {
  const ACCEPTED = 'This invite was already accepted. Sign in to continue.';
  // The person's first sign-in, as the API does it for a token with their verified email.
  const signIn = (email: string) =>
    loadPrincipal(
      w.t.db,
      { subject: `subject-${crypto.randomUUID()}`, email, emailVerified: true },
      () => undefined,
    );
  const withoutId = (body: unknown) => ({ ...errorOf(body), requestId: undefined });

  it('says the person already came in, and nothing about who they are', async () => {
    const first = await invited(w);
    await signIn(first.email);

    const res = await open(first.token);

    expect(res.status).toBe(404);
    expect(errorOf(res.body)).toEqual({
      code: 'not_found',
      message: ACCEPTED,
      details: [INVITE_ACCEPTED],
      requestId: res.headers['x-request-id'],
    });
    expect(res.headers['cache-control']).toBe('no-store');
    const sent = JSON.stringify(res.body);
    for (const theirs of [first.email, first.personId, w.orgName, w.org]) {
      expect(sent).not.toContain(theirs);
    }
  });

  it('needs the whole link: one that is nearly it is answered as one that never was', async () => {
    const first = await invited(w);
    await signIn(first.email);
    const last = first.token.endsWith('A') ? 'B' : 'A';
    const nearly = [
      `${first.token.slice(0, -1)}${last}`,
      first.token.slice(0, -1),
      `${first.token}A`,
      first.token.toLowerCase() === first.token
        ? first.token.toUpperCase()
        : first.token.toLowerCase(),
      first.tokenHash,
    ];
    const never = await open('never-made');

    const answers = await Promise.all(nearly.map((token) => open(token)));

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect(withoutId(res.body)).toEqual(withoutId(never.body));
      expect(errorOf(res.body)).not.toHaveProperty('details');
      expect(Object.keys(res.headers).sort()).toEqual(Object.keys(never.headers).sort());
    }
  });

  it('does not say it of someone who came in after their link ran out', async () => {
    const late = await invited(w);
    await changeInvite(w, late.personId, { expiresAt: new Date(Date.now() - 1000) });
    await signIn(late.email);

    const res = await open(late.token);

    expect(errorOf(res.body)).toMatchObject({ code: 'not_found', message: GONE });
    expect(errorOf(res.body)).not.toHaveProperty('details');
  });

  it('logs that it was opened again, by ids, and never the token', async () => {
    const first = await invited(w);
    await signIn(first.email);
    w.logged.length = 0;

    await open(first.token);

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toEqual([
      expect.objectContaining({
        level: 'info',
        msg: 'invite opened after it was accepted',
        personId: first.personId,
        inviteId: row.id,
      }),
    ]);
    const written = JSON.stringify(w.logged);
    expect(written).not.toContain(first.token);
    expect(written).not.toContain(first.tokenHash);
    expect(written).not.toContain(first.email);
  });
});

describe('GET /mail/status', () => {
  it('says whether invites go out by mail', async () => {
    const on = await as(w).get('/mail/status');
    const off = await as(w, w.admin, { mailer: noMailer }).get('/mail/status');

    expect(MailStatusResponse.parse(on.body)).toEqual({ configured: true });
    expect(off.body).toEqual({ configured: false });
  });

  it('answers 403 to someone who may not manage people, and 401 without a token', async () => {
    expect((await as(w, w.manager).get('/mail/status')).status).toBe(403);
    expect((await request(inviteApp(w)).get('/mail/status')).status).toBe(401);
  });
});

describe('an install that was never told its web address', () => {
  const nowhere = { webOrigin: undefined };
  // A screen tells this refusal from any other `conflict` by this detail, not by the message.
  const NAMED = [{ path: 'webAddress', message: 'not set' }];

  it('makes no invite and adds nobody, and says which setting is missing', async () => {
    const email = `nowhere-${crypto.randomUUID()}@example.com`;

    const res = await as(w, w.admin, nowhere)
      .post('/invites')
      .send({ emails: [email] });

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({ code: 'conflict' });
    expect(errorOf(res.body).message).toContain('LMS_WEB_URL');
    expect(errorOf(res.body).details).toEqual(NAMED);
    const list = await as(w).get('/people?limit=100');
    expect(JSON.stringify(list.body)).not.toContain(email);
  });

  it('sends no invite again, and still opens the links it has made', async () => {
    const first = await invited(w);

    const res = await as(w, w.admin, nowhere).post(`/people/${first.personId}/invite/resend`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({ code: 'conflict', details: NAMED });
    expect(
      (await request(inviteApp(w, undefined, nowhere)).get(`/invites/open/${first.token}`)).status,
    ).toBe(200);
  });
});

// Adding an invite route, or changing who may call one, means changing this list on purpose.
describe('the invite routes', () => {
  it('are exactly these, each with this access rule', () => {
    const routes = inviteApp(w, w.admin).locals.routes as RouteInfo[];
    const ours = routes.filter((route) => /invite|mail/.test(route.path));

    expect(ours.map((route) => [route.method, route.path, route.access])).toEqual([
      ['post', '/invites', 'people.manage'],
      ['post', '/people/:id/invite/resend', 'people.manage'],
      ['post', '/people/:id/invite/cancel', 'people.manage'],
      ['get', '/invites/open/:token', 'public'],
      ['post', '/invites/open/:token/password', 'public'],
      ['get', '/mail/status', 'people.manage'],
    ]);
  });
});
