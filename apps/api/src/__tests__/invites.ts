import { eq } from 'drizzle-orm';
import express, { type Express } from 'express';
import request from 'supertest';
import { schema, type Database } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';
import { errorHandler, notFound } from '../http/error-handler.js';
import { assignRequestId, type LogEntry } from '../http/request-context.js';
import { createApi } from '../http/route.js';
import { type SignInAccounts } from '../invites/accounts.js';
import { hashOf } from '../invites/link.js';
import { inviteSetup, type InviteSetup } from '../invites/setup.js';
import { fakeMailer, type FakeMailer, type MailMessage, type MailResult } from '../mail/mailer.js';
import { registerInviteRoutes } from '../routes/invites.js';
import { registerPeopleRoutes } from '../routes/people.js';
import { seedPrincipal } from './people.js';
import { signedInAs } from './test-app.js';

export const WEB = 'http://lms.test';
export const MINUTE_MS = 60_000;
export const GONE = 'This invite link is no longer valid. Ask your administrator for a new one.';

export interface InviteWorld {
  t: OpenTestDb;
  org: string;
  orgName: string;
  admin: Principal;
  itAdmin: Principal;
  manager: Principal;
  mailer: FakeMailer;
  /** How the next mails go. Sent, unless a test says otherwise. */
  mail: { result: (message: MailMessage) => MailResult };
  /** Everyone an account was asked for. */
  accounts: string[];
  logged: LogEntry[];
  close: () => Promise<void>;
}

export async function openInviteWorld(): Promise<InviteWorld> {
  const t = await openTestDb();
  const org = await seedOrganisation(t.db);
  const names = await t.db.select().from(schema.organisations);
  const orgName = names.find((row) => row.id === org)?.name ?? '';
  const mail: InviteWorld['mail'] = { result: () => ({ outcome: 'sent' }) };
  return {
    t,
    org,
    orgName,
    admin: await seedPrincipal(t, org, 'admin'),
    itAdmin: await seedPrincipal(t, org, 'it_admin'),
    manager: await seedPrincipal(t, org, 'manager'),
    mailer: fakeMailer((message) => mail.result(message)),
    mail,
    accounts: [],
    logged: [],
    close: () => t.close(),
  };
}

type Wiring = Partial<InviteSetup>;

/** The people and invite routes over the world's tables, called as `principal`. */
export function inviteApp(w: InviteWorld, principal?: Principal, wiring: Wiring = {}): Express {
  const db: Database = w.t.db;
  const app = express();
  app.use(assignRequestId);
  const nobody = () => Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));
  const api = createApi(app, principal ? signedInAs(principal) : nobody, (entry) => {
    w.logged.push(entry);
  });
  const accounts: SignInAccounts = {
    ensureFor: ({ personId }) => Promise.resolve(void w.accounts.push(personId)),
  };
  registerPeopleRoutes(api, () => db);
  registerInviteRoutes(
    api,
    () => db,
    inviteSetup({ mailer: w.mailer, accounts, webOrigin: WEB, ...wiring }),
  );
  app.locals.routes = api.routes;
  app.use(notFound);
  app.use(errorHandler(() => undefined));
  return app;
}

export const as = (w: InviteWorld, principal: Principal = w.admin, wiring: Wiring = {}) =>
  request(inviteApp(w, principal, wiring));

let made = 0;
export const anAddress = (): string => `invited${++made}-${crypto.randomUUID()}@example.com`;

/** The token of the link in a mail the fake kept. */
export function tokenIn(message: MailMessage | undefined): string {
  const found = new RegExp(`${WEB}/invite/([\\w-]+)`).exec(message?.text ?? '');
  if (!found) {
    throw new Error('the mail holds no invite link');
  }
  return found[1];
}

export const mailTo = (w: InviteWorld, email: string): MailMessage | undefined =>
  w.mailer.sent.findLast((message) => message.to === email);

export async function inviteRows(w: InviteWorld, userId: string) {
  const rows = await w.t.db.select().from(schema.personInvites);
  return rows.filter((row) => row.userId === userId);
}

/** Invites one new address as `by` and gives back who was made and the token they were mailed. */
export async function invited(w: InviteWorld, by: Principal = w.admin, extra: object = {}) {
  const email = anAddress();
  const res = await as(w, by)
    .post('/invites')
    .send({ emails: [email], ...extra });
  const personId = (res.body as { results: { personId: string }[] }).results[0].personId;
  const token = tokenIn(mailTo(w, email));
  return { email, personId, token, tokenHash: hashOf(token) };
}

type InviteRow = typeof schema.personInvites.$inferInsert;
type UserRow = typeof schema.users.$inferInsert;

// The API does not depend on the query builder, so a test changes rows through its own helper.
export async function changeInvite(w: InviteWorld, userId: string, set: Partial<InviteRow>) {
  await w.t.db.update(schema.personInvites).set(set).where(eq(schema.personInvites.userId, userId));
}

export async function changeUser(w: InviteWorld, id: string, set: Partial<UserRow>) {
  await w.t.db.update(schema.users).set(set).where(eq(schema.users.id, id));
}

/** Lets the minute between two invites pass for this person. */
export const aMinuteLater = (w: InviteWorld, userId: string) =>
  changeInvite(w, userId, { lastSentAt: new Date(Date.now() - MINUTE_MS - 1000) });
