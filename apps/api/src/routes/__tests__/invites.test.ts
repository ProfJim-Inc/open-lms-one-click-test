import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ErrorBody, InvitesResponse, Person } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import {
  anAddress,
  as,
  changeInvite,
  inviteApp,
  inviteRows,
  mailTo,
  openInviteWorld,
  tokenIn,
  WEB,
  type InviteWorld,
} from '../../__tests__/invites.js';
import {
  auditAbout,
  giveRoleRow,
  personRow,
  roleRows,
  seedSignedIn,
} from '../../__tests__/people.js';
import { hashOf } from '../../invites/link.js';
import { noMailer } from '../../mail/mailer.js';

let w: InviteWorld;

beforeAll(async () => {
  w = await openInviteWorld();
});

beforeEach(() => {
  w.mail.result = () => ({ outcome: 'sent' });
  w.logged.length = 0;
  w.accounts.length = 0;
});

afterAll(async () => {
  await w.close();
});

const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const invite = (body: object, by = w.admin) => as(w, by).post('/invites').send(body);
const peopleCount = async () => (await w.t.db.select().from(schema.users)).length;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe('POST /invites', () => {
  it('adds each new address as an invited person and mails them a link', async () => {
    const [first, second] = [anAddress(), anAddress()];

    const res = await invite({ emails: [first, second] });

    expect(res.status).toBe(200);
    expect(InvitesResponse.parse(res.body)).toEqual(res.body);
    expect(res.body.results).toEqual([
      { email: first, outcome: 'invited', personId: expect.any(String), mail: 'sent' },
      { email: second, outcome: 'invited', personId: expect.any(String), mail: 'sent' },
    ]);
    const [{ personId }] = res.body.results;
    expect(await personRow(w.t, personId)).toMatchObject({
      email: first,
      status: 'invited',
      externalId: null,
      displayName: null,
    });
    expect(mailTo(w, first)).toMatchObject({
      to: first,
      subject: `You've been invited to join the ${w.orgName} learning platform`,
    });
    expect(mailTo(w, second)?.html).toContain(`${WEB}/invite/`);
  });

  it('keeps only the hash of the link, for seven days, and says who invited', async () => {
    const email = anAddress();
    const before = Date.now();

    const res = await invite({ emails: [email] });

    const token = tokenIn(mailTo(w, email));
    const [row] = await inviteRows(w, res.body.results[0].personId);
    expect(row).toMatchObject({
      tokenHash: hashOf(token),
      invitedBy: w.admin.id,
      sendCount: 1,
      lastMailOutcome: 'sent',
      cancelledAt: null,
    });
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.expiresAt.getTime() - row.lastSentAt.getTime()).toBe(WEEK_MS);
    expect(row.lastSentAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(token).toMatch(/^[\w-]{43}$/);
  });

  it('shows the invite on the person, in the list and alone', async () => {
    const email = anAddress();
    const res = await invite({ emails: [email] });
    const { personId } = res.body.results[0];

    const one = await as(w).get(`/people/${personId}`);
    const list = await as(w).get('/people?limit=100');

    const [row] = await inviteRows(w, personId);
    const shown = {
      sentAt: row.lastSentAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      sendCount: 1,
      mail: 'sent',
    };
    expect(Person.parse(one.body).invite).toEqual(shown);
    const listed = (list.body.items as Person[]).find((person) => person.id === personId);
    expect(listed?.invite).toEqual(shown);
    const me = (list.body.items as Person[]).find((person) => person.id === w.admin.id);
    expect(me?.invite).toBeNull();
  });

  it('reads addresses as adding a person does, once each, and drops empty entries', async () => {
    const email = anAddress();

    const res = await invite({ emails: [`  ${email.toUpperCase()} `, email, '', '   '] });

    expect(res.body.results).toEqual([
      { email, outcome: 'invited', personId: expect.any(String), mail: 'sent' },
    ]);
  });

  it('gives each address its own outcome, in the order given', async () => {
    const known = anAddress();
    const knownId = await seedSignedIn(w.t, w.org, { email: known });
    const fresh = anAddress();
    const mails = w.mailer.sent.length;

    const res = await invite({ emails: ['not an address', known, fresh, 'also@bad'] });

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { email: 'not an address', outcome: 'invalid' },
      { email: known, outcome: 'already_member', personId: knownId },
      { email: fresh, outcome: 'invited', personId: expect.any(String), mail: 'sent' },
      { email: 'also@bad', outcome: 'invalid' },
    ]);
    expect(w.mailer.sent).toHaveLength(mails + 1);
    expect(await inviteRows(w, knownId)).toEqual([]);
  });

  it('says so when the address is a deactivated person’s, and leaves them as they are', async () => {
    const email = anAddress();
    const goneId = await seedPerson(w.t.db, w.org, {
      email,
      status: 'deactivated',
      deactivatedAt: new Date('2026-01-02T03:04:05Z'),
    });
    const mails = w.mailer.sent.length;

    const res = await invite({ emails: [email] });

    expect(res.status).toBe(200);
    expect(InvitesResponse.parse(res.body)).toEqual(res.body);
    expect(res.body.results).toEqual([
      {
        email,
        outcome: 'already_member',
        personId: goneId,
        deactivated: true,
        hasSignedIn: false,
        canReactivate: true,
      },
    ]);
    expect(w.mailer.sent).toHaveLength(mails);
    expect((await personRow(w.t, goneId))?.status).toBe('deactivated');
    expect(w.logged).toEqual([
      expect.objectContaining({ msg: 'invite created', alreadyMember: 1, deactivated: 1 }),
    ]);
    expect(JSON.stringify(w.logged)).not.toContain(email);
  });

  it('says of a deactivated person whether they signed in before, and whether the asker may reactivate them', async () => {
    const email = anAddress();
    const state = { email, status: 'deactivated' as const, deactivatedAt: new Date() };
    const goneId = await seedSignedIn(w.t, w.org, state);
    await giveRoleRow(w.t, w.org, goneId, 'it_admin');
    const told = (canReactivate: boolean) => [
      {
        email,
        outcome: 'already_member',
        personId: goneId,
        deactivated: true,
        hasSignedIn: true,
        canReactivate,
      },
    ];

    const byAdmin = await invite({ emails: [email] });
    const byItAdmin = await invite({ emails: [email] }, w.itAdmin);

    expect(byAdmin.body.results).toEqual(told(false));
    expect(byItAdmin.body.results).toEqual(told(true));
    expect(InvitesResponse.parse(byAdmin.body)).toEqual(byAdmin.body);
  });

  it('answers only invalid outcomes for a list with no address in it', async () => {
    const res = await invite({ emails: ['nobody', 'x@'] });

    expect(res.status).toBe(200);
    expect(res.body.results.map((result: { outcome: string }) => result.outcome)).toEqual([
      'invalid',
      'invalid',
    ]);
  });

  it('invites someone who was added by hand and is still waiting to sign in', async () => {
    const email = anAddress();
    const byHand = await seedPerson(w.t.db, w.org, { email });

    const res = await invite({ emails: [email] });

    expect(res.body.results).toEqual([
      { email, outcome: 'invited', personId: byHand, mail: 'sent' },
    ]);
    expect(await inviteRows(w, byHand)).toHaveLength(1);
    expect(tokenIn(mailTo(w, email))).toBeTruthy();
  });

  it('leaves someone invited a moment ago as they are, and mails nothing', async () => {
    const email = anAddress();
    await invite({ emails: [email] });
    const mails = w.mailer.sent.length;

    const res = await invite({ emails: [email] });

    expect(res.body.results).toMatchObject([{ email, outcome: 'already_member' }]);
    expect(w.mailer.sent).toHaveLength(mails);
  });

  it('asks for a sign-in account for each person it invites, and for nobody else', async () => {
    const known = anAddress();
    await seedSignedIn(w.t, w.org, { email: known });

    const res = await invite({ emails: [anAddress(), known, anAddress()] });

    const made = res.body.results.flatMap((result: { outcome: string; personId: string }) =>
      result.outcome === 'invited' ? [result.personId] : [],
    );
    expect([...w.accounts].sort()).toEqual([...made].sort());
  });

  it('still invites when the sign-in account could not be made', async () => {
    const email = anAddress();
    const accounts = { ensureFor: () => Promise.reject(new Error('the provider is down')) };

    const res = await as(w, w.admin, { accounts })
      .post('/invites')
      .send({ emails: [email] });

    expect(res.body.results).toMatchObject([{ outcome: 'invited', mail: 'sent' }]);
    expect(w.logged.map((line) => line.msg)).toContain('invite account failed');
  });
});

describe('POST /invites with a role or a unit', () => {
  it('gives the role and places the person in the unit', async () => {
    const email = anAddress();
    const unitId = await seedUnit(w.t.db, w.org);

    const res = await invite({ emails: [email], role: 'author', unitId });

    const { personId } = res.body.results[0];
    expect(await roleRows(w.t, personId)).toEqual([{ role: 'author', source: 'manual' }]);
    const members = await w.t.db.select().from(schema.orgUnitMembers);
    expect(members.filter((row) => row.userId === personId)).toMatchObject([{ orgUnitId: unitId }]);
    const actions = (await auditAbout(w.t, personId)).map((event) => event.action).sort();
    expect(actions).toEqual([
      'person.created',
      'person.updated',
      'role.given',
      'unit.member_added',
    ]);
  });

  it('refuses the whole list for a role above the caller, and writes nothing', async () => {
    const before = await peopleCount();
    const mails = w.mailer.sent.length;

    const res = await invite({ emails: [anAddress(), anAddress()], role: 'it_admin' });

    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
    expect(await peopleCount()).toBe(before);
    expect(w.mailer.sent).toHaveLength(mails);
  });

  it('lets an IT admin invite an IT admin', async () => {
    const res = await invite({ emails: [anAddress()], role: 'it_admin' }, w.itAdmin);

    expect(res.status).toBe(200);
    expect(await roleRows(w.t, res.body.results[0].personId)).toEqual([
      { role: 'it_admin', source: 'manual' },
    ]);
  });

  it('refuses the whole list for a unit that is not there, and writes nothing', async () => {
    const before = await peopleCount();

    const res = await invite({ emails: [anAddress()], unitId: crypto.randomUUID() });

    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
    expect(await peopleCount()).toBe(before);
  });

  it('does not take a unit of another organisation', async () => {
    const elsewhere = await seedUnit(w.t.db, await seedOrganisation(w.t.db));

    const res = await invite({ emails: [anAddress()], unitId: elsewhere });

    expect(res.status).toBe(404);
  });
});

describe('POST /invites when the mail does not go out', () => {
  it('answers the link when mail is not set up, and notes it', async () => {
    const email = anAddress();

    const res = await as(w, w.admin, { mailer: noMailer })
      .post('/invites')
      .send({ emails: [email] });

    const [result] = InvitesResponse.parse(res.body).results;
    expect(result).toMatchObject({ outcome: 'invited', mail: 'not_configured' });
    expect(result.link).toMatch(new RegExp(`^${WEB}/invite/[\\w-]{43}$`));
    const [row] = await inviteRows(w, result.personId ?? '');
    expect(row.lastMailOutcome).toBe('not_configured');
    expect(row.tokenHash).toBe(hashOf(result.link?.split('/').pop() ?? ''));
  });

  it('answers the link for the one address whose mail failed', async () => {
    const [fine, refused] = [anAddress(), anAddress()];
    w.mail.result = ({ to }) =>
      to === refused ? { outcome: 'failed', reason: 'EENVELOPE 550' } : { outcome: 'sent' };

    const res = await invite({ emails: [fine, refused] });

    expect(res.body.results).toEqual([
      { email: fine, outcome: 'invited', personId: expect.any(String), mail: 'sent' },
      {
        email: refused,
        outcome: 'invited',
        personId: expect.any(String),
        mail: 'failed',
        link: expect.stringContaining(`${WEB}/invite/`),
      },
    ]);
    const [row] = await inviteRows(w, res.body.results[1].personId);
    expect(row.lastMailOutcome).toBe('failed');
    const one = await as(w).get(`/people/${res.body.results[1].personId}`);
    expect(one.body.invite.mail).toBe('failed');
  });

  it('reads an outcome that was never written down as failed', async () => {
    const email = anAddress();
    const res = await invite({ emails: [email] });
    const { personId } = res.body.results[0];
    await changeInvite(w, personId, { lastMailOutcome: null });

    const one = await as(w).get(`/people/${personId}`);

    expect(Person.parse(one.body).invite?.mail).toBe('failed');
  });
});

describe('POST /invites that is refused before anything is read', () => {
  it.each([
    ['no addresses', { emails: [] }],
    ['more than a hundred entries', { emails: Array.from({ length: 101 }, () => 'a@example.com') }],
    ['a role that does not exist', { emails: ['a@example.com'], role: 'owner' }],
    ['a unit id that is not an id', { emails: ['a@example.com'], unitId: 'team-1' }],
    ['a field the shape does not name', { emails: ['a@example.com'], displayName: 'A' }],
    ['no list at all', {}],
  ])('answers 400 for %s', async (_what, body) => {
    const res = await invite(body);

    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
  });

  it('answers 403 to someone who may not manage people', async () => {
    const before = await peopleCount();

    const res = await invite({ emails: [anAddress()] }, w.manager);

    expect(res.status).toBe(403);
    expect(await peopleCount()).toBe(before);
  });

  it('asks to sign in when there is no token', async () => {
    const res = await request(inviteApp(w))
      .post('/invites')
      .send({ emails: [anAddress()] });

    expect(res.status).toBe(401);
  });
});

describe('what POST /invites writes to the log', () => {
  it('counts what happened, and names no address, link or token', async () => {
    const known = anAddress();
    await seedSignedIn(w.t, w.org, { email: known });
    const fresh = anAddress();
    const unitId = await seedUnit(w.t.db, w.org);
    w.mail.result = () => ({ outcome: 'failed', reason: 'EENVELOPE 550' });

    const res = await invite({ emails: [fresh, known, 'nobody'], role: 'manager', unitId });

    const { personId, link } = res.body.results[0];
    const [row] = await inviteRows(w, personId);
    expect(w.logged).toEqual([
      expect.objectContaining({
        level: 'warn',
        msg: 'invite mail failed',
        personId,
        inviteId: row.id,
        reason: 'EENVELOPE 550',
      }),
      expect.objectContaining({
        level: 'info',
        msg: 'invite created',
        invited: 1,
        alreadyMember: 1,
        invalid: 1,
        mailed: 0,
        role: 'manager',
        unitId,
      }),
    ]);
    const written = JSON.stringify(w.logged);
    for (const secret of [fresh, known, link, link.split('/').pop(), row.tokenHash]) {
      expect(written).not.toContain(secret);
    }
  });

  it('writes a line for each mail that went out', async () => {
    const res = await invite({ emails: [anAddress()] });

    const { personId } = res.body.results[0];
    expect(w.logged.map((line) => line.msg)).toEqual(['invite sent', 'invite created']);
    expect(w.logged[0]).toMatchObject({ personId });
  });
});
