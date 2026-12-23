import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InviteOpenResponse, InvitesResponse, Person } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  openRealPostgres,
  seedOrganisation,
  type OpenTestDb,
  type RealPostgres,
  type TestDb,
} from '@open-lms/db/testing';
import { loadPrincipal, type Principal } from '../auth/principal.js';
import { logTo } from '../http/request-context.js';
import { hashOf } from '../invites/link.js';
import { startCatcher, type Catcher, type CaughtMail } from '../mail/__tests__/catcher.js';
import { smtpMailer, type SmtpMailer } from '../mail/smtp.js';
import { loggedApp, type LoggedApp } from './logged-app.js';
import { seedPrincipal } from './people.js';
import { signedInAs } from './test-app.js';

const URL = process.env.TEST_POSTGRES_URL;
const WEB = 'http://lms.test';
const MINUTE_MS = 60_000;

// The whole API over a real Postgres, mailing through SMTP to a server that keeps what it gets.
describe.skipIf(!URL)('inviting people, end to end on real Postgres', () => {
  let real: RealPostgres;
  let db: TestDb;
  let catcher: Catcher;
  let mailer: SmtpMailer;
  let logged: LoggedApp;
  let admin: Principal;
  let org: string;
  const emails = ['ada.e2e@example.com', 'grace.e2e@example.com'];
  const people: Record<string, string> = {};
  const tokens: Record<string, string> = {};

  const api = () => request(logged.app);
  const mailFor = (email: string): CaughtMail | undefined =>
    catcher.mails.findLast((mail) => mail.recipients.includes(email));
  const tokenOf = (mail: CaughtMail | undefined): string =>
    new RegExp(`${WEB}/invite/([\\w-]+)`).exec(mail?.parts['text/plain'] ?? '')?.[1] ?? '';
  const inviteOf = async (userId: string) => {
    const rows = await db
      .select()
      .from(schema.personInvites)
      .where(eq(schema.personInvites.userId, userId));
    return rows[0];
  };
  const userOf = async (id: string) =>
    (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];

  beforeAll(async () => {
    real = await openRealPostgres(URL ?? '', 'invites_api');
    db = real.db as unknown as TestDb;
    const t: OpenTestDb = { db, close: real.close } as OpenTestDb;
    org = await seedOrganisation(db);
    admin = await seedPrincipal(t, org, 'admin');
    catcher = await startCatcher();
    mailer = smtpMailer({
      host: '127.0.0.1',
      port: catcher.port,
      secure: false,
      from: 'Learning <no-reply@lms.test>',
    });
    logged = loggedApp({
      db: real.db,
      authenticate: signedInAs(admin),
      invites: { mailer, webOrigin: WEB },
    });
  });

  afterAll(async () => {
    mailer.close();
    await catcher.close();
    await real.close();
  });

  it('invites two addresses with a role, and two mails arrive', async () => {
    const res = await api().post('/invites').send({ emails, role: 'author' });

    expect(res.status).toBe(200);
    expect(InvitesResponse.parse(res.body).results).toEqual(
      emails.map((email) => ({
        email,
        outcome: 'invited',
        personId: expect.any(String),
        mail: 'sent',
      })),
    );
    expect(catcher.mails).toHaveLength(2);
    for (const { email, personId } of InvitesResponse.parse(res.body).results) {
      people[email] = personId ?? '';
      const mail = mailFor(email);
      tokens[email] = tokenOf(mail);
      expect(mail?.recipients).toEqual([email]);
      expect(mail?.sender).toBe('no-reply@lms.test');
      expect(mail?.subject).toContain("You've been invited to join");
      expect(mail?.parts['text/html']).toContain(`${WEB}/invite/${tokens[email]}`);
      expect(tokens[email]).toMatch(/^[\w-]{43}$/);
    }
  });

  it('wrote the people, their role, their invite and the records', async () => {
    for (const email of emails) {
      const id = people[email];
      expect(await userOf(id)).toMatchObject({
        organisationId: org,
        email,
        status: 'invited',
        externalId: null,
      });
      const roles = await db
        .select()
        .from(schema.roleAssignments)
        .where(eq(schema.roleAssignments.userId, id));
      expect(roles).toMatchObject([{ role: 'author', source: 'manual', orgUnitId: null }]);
      const invite = await inviteOf(id);
      expect(invite).toMatchObject({
        organisationId: org,
        tokenHash: hashOf(tokens[email]),
        invitedBy: admin.id,
        sendCount: 1,
        lastMailOutcome: 'sent',
        cancelledAt: null,
      });
      expect(invite.expiresAt.getTime() - invite.lastSentAt.getTime()).toBe(
        7 * 24 * 60 * MINUTE_MS,
      );
      const audit = await db
        .select()
        .from(schema.auditEvents)
        .where(eq(schema.auditEvents.targetId, id));
      expect(audit.map((event) => event.action).sort()).toEqual([
        'person.created',
        'person.updated',
        'role.given',
      ]);
      expect(audit.find((event) => event.action === 'person.updated')?.details).toEqual({
        changed: ['invite'],
      });
      expect(audit.every((event) => event.actorId === admin.id)).toBe(true);
    }
  });

  it('opens the link without a sign-in, with the organisation and the landing', async () => {
    const [ada] = emails;
    const [{ name }] = await db
      .select()
      .from(schema.organisations)
      .where(eq(schema.organisations.id, org));

    const res = await api().get(`/invites/open/${tokens[ada]}`);

    expect(res.status).toBe(200);
    expect(InviteOpenResponse.parse(res.body)).toEqual({
      organisationName: name,
      email: ada,
      landing: '/admin',
      account: 'none',
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('shows the invite on the person', async () => {
    const res = await api().get(`/people/${people[emails[0]]}`);

    expect(Person.parse(res.body)).toMatchObject({
      status: 'invited',
      invite: { sendCount: 1, mail: 'sent' },
    });
  });

  it('a resend within the minute is refused; after it, the link is replaced', async () => {
    const [ada] = emails;
    const id = people[ada];
    expect((await api().post(`/people/${id}/invite/resend`)).status).toBe(429);
    await db
      .update(schema.personInvites)
      .set({ lastSentAt: new Date(Date.now() - 2 * MINUTE_MS) })
      .where(eq(schema.personInvites.userId, id));

    const res = await api().post(`/people/${id}/invite/resend`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ mail: 'sent' });
    expect(catcher.mails).toHaveLength(3);
    const next = tokenOf(mailFor(ada));
    expect(next).not.toBe(tokens[ada]);
    expect(await inviteOf(id)).toMatchObject({
      tokenHash: hashOf(next),
      sendCount: 2,
      lastMailOutcome: 'sent',
    });
    expect((await api().get(`/invites/open/${tokens[ada]}`)).status).toBe(404);
    expect((await api().get(`/invites/open/${next}`)).status).toBe(200);
    tokens[ada] = next;
  });

  it('cancel deactivates the person and ends the invite and its link', async () => {
    const [ada, grace] = emails;
    const id = people[ada];

    const res = await api().post(`/people/${id}/invite/cancel`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'deactivated', invite: null });
    const user = await userOf(id);
    expect(user.status).toBe('deactivated');
    expect(user.deactivatedAt).toBeInstanceOf(Date);
    expect((await inviteOf(id)).cancelledAt).toBeInstanceOf(Date);
    expect((await api().get(`/invites/open/${tokens[ada]}`)).status).toBe(404);
    expect((await api().get(`/invites/open/${tokens[grace]}`)).status).toBe(200);
    expect((await inviteOf(people[grace])).cancelledAt).toBeNull();
  });

  it('the first sign-in of the other person accepts their invite', async () => {
    const [, grace] = emails;
    const id = people[grace];

    const principal = await loadPrincipal(
      real.db,
      { subject: `subject-${crypto.randomUUID()}`, email: grace, emailVerified: true },
      logTo(logged.logger),
    );

    expect(principal).toMatchObject({ id, roles: ['author'] });
    expect(await userOf(id)).toMatchObject({ status: 'active' });
    const invite = await inviteOf(id);
    expect(invite.acceptedAt).toBeInstanceOf(Date);
    expect(invite.cancelledAt).toBeNull();
    expect((await api().get(`/invites/open/${tokens[grace]}`)).status).toBe(404);
    expect((await api().get(`/people/${id}`)).body).toMatchObject({
      status: 'active',
      invite: null,
    });
    expect((await api().post(`/people/${id}/invite/resend`)).status).toBe(409);
    expect(logged.lines()).toContainEqual(
      expect.objectContaining({ msg: 'invite accepted', inviteId: invite.id, personId: id }),
    );
  });

  it('logged each step with ids, and never an address, a link or a token', () => {
    const lines = logged.lines();
    const messages = lines.map((line) => line.msg);
    for (const msg of ['invite created', 'invite sent', 'invite opened', 'invite resent']) {
      expect(messages).toContain(msg);
    }
    expect(messages).toContain('invite cancelled');
    const written = JSON.stringify(lines);
    for (const secret of [...emails, ...Object.values(tokens), `${WEB}/invite`]) {
      expect(written).not.toContain(secret);
    }
  });
});
