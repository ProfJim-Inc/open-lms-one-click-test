import { eq } from 'drizzle-orm';
import request from 'supertest';
import { InvitesResponse, type InviteResult } from '@open-lms/contracts';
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
import { startCatcher, type Catcher, type CaughtMail } from '../mail/__tests__/catcher.js';
import { type Mailer } from '../mail/mailer.js';
import { smtpMailer } from '../mail/smtp.js';
import { closeMailer } from '../invites/setup.js';
import { loggedApp, type Line, type LoggedApp } from './logged-app.js';
import { seedPrincipal } from './people.js';
import { signedInAs } from './test-app.js';

/** The server CI and a developer point this at. Without it these files are skipped. */
export const POSTGRES_URL = process.env.TEST_POSTGRES_URL;
export const WEB = 'http://lms.test';
export const MINUTE_MS = 60_000;
const LINK = new RegExp(`${WEB}/invite/([\\w-]+)`);

/** The token in a link, wherever the link was read: an answer, or the text of a mail. */
export const tokenIn = (text: string | undefined): string => LINK.exec(text ?? '')?.[1] ?? '';

let made = 0;
export const anAddress = (name = 'invited'): string =>
  `${name}${++made}-${crypto.randomUUID()}@example.com`;

/** The whole API over a real Postgres, called as an admin, with its log lines kept. */
export interface E2eWorld {
  db: TestDb;
  real: RealPostgres;
  org: string;
  orgName: string;
  admin: Principal;
  logged: LoggedApp;
  /** Mail that arrived over SMTP. Empty when the world was opened with mail off. */
  mails: CaughtMail[];
  close: () => Promise<void>;
}

async function mailFor(how: 'smtp' | 'off'): Promise<{ mailer?: Mailer; catcher?: Catcher }> {
  if (how === 'off') {
    return {};
  }
  const catcher = await startCatcher();
  const from = 'Learning <no-reply@lms.test>';
  const mailer = smtpMailer({ host: '127.0.0.1', port: catcher.port, secure: false, from });
  return { mailer, catcher };
}

export async function openE2eWorld(name: string, mail: 'smtp' | 'off'): Promise<E2eWorld> {
  const real = await openRealPostgres(POSTGRES_URL ?? '', name);
  const db = real.db as unknown as TestDb;
  const org = await seedOrganisation(db);
  const [{ name: orgName }] = await db
    .select()
    .from(schema.organisations)
    .where(eq(schema.organisations.id, org));
  const admin = await seedPrincipal({ db, close: real.close } as OpenTestDb, org, 'admin');
  const { mailer, catcher } = await mailFor(mail);
  const logged = loggedApp({
    db: real.db,
    authenticate: signedInAs(admin),
    invites: { ...(mailer ? { mailer } : {}), webOrigin: WEB },
  });
  const close = async (): Promise<void> => {
    if (mailer) {
      closeMailer(mailer);
    }
    await catcher?.close();
    await real.close();
  };
  return { db, real, org, orgName, admin, logged, mails: catcher?.mails ?? [], close };
}

export const api = (w: E2eWorld) => request(w.logged.app);
export const open = (w: E2eWorld, token: string) => api(w).get(`/invites/open/${token}`);
export const resend = (w: E2eWorld, id: string) => api(w).post(`/people/${id}/invite/resend`);
export const cancel = (w: E2eWorld, id: string) => api(w).post(`/people/${id}/invite/cancel`);

export async function invite(w: E2eWorld, emails: string[], extra: object = {}) {
  const res = await api(w)
    .post('/invites')
    .send({ emails, ...extra });
  return InvitesResponse.parse(res.body).results;
}

export const mailsTo = (w: E2eWorld, email: string): CaughtMail[] =>
  w.mails.filter((mail) => mail.recipients.includes(email));

/** The token of the link in the newest mail that arrived for this address. */
export const mailedToken = (w: E2eWorld, email: string): string =>
  tokenIn(mailsTo(w, email).at(-1)?.parts['text/plain']);

export interface Invited extends InviteResult {
  personId: string;
  /** From the link in the answer (mail off) or in the mail that arrived. */
  token: string;
}

/** Invites one new address and reads the token of its link. */
export async function inviteOne(w: E2eWorld, extra: object = {}): Promise<Invited> {
  const email = anAddress();
  const [result] = await invite(w, [email], extra);
  const token = result.link ? tokenIn(result.link) : mailedToken(w, email);
  return { ...result, personId: result.personId ?? '', token };
}

export const inviteRowsOf = (w: E2eWorld, userId: string) =>
  w.db.select().from(schema.personInvites).where(eq(schema.personInvites.userId, userId));

export async function userOf(w: E2eWorld, id: string) {
  const [user] = await w.db.select().from(schema.users).where(eq(schema.users.id, id));
  return user;
}

export async function rolesOf(w: E2eWorld, userId: string): Promise<string[]> {
  const rows = await w.db
    .select()
    .from(schema.roleAssignments)
    .where(eq(schema.roleAssignments.userId, userId));
  return rows.map((row) => row.role).sort();
}

/** Lets the minute between two links pass for this person, without waiting for it. */
export const aMinuteLater = (w: E2eWorld, userId: string) =>
  w.db
    .update(schema.personInvites)
    .set({ lastSentAt: new Date(Date.now() - 2 * MINUTE_MS) })
    .where(eq(schema.personInvites.userId, userId));

/** The person's first sign-in, as the API does it for a token with their verified email. */
export const signInAs = (w: E2eWorld, email: string, name?: string): Promise<Principal> =>
  loadPrincipal(
    w.real.db,
    { subject: `subject-${crypto.randomUUID()}`, email, emailVerified: true, name },
    logTo(w.logged.logger),
  );

/** The domain lines written since `from`, as message and ids. */
export function linesSince(w: E2eWorld, from: number, messages: readonly string[]): Line[] {
  return w.logged
    .lines()
    .slice(from)
    .filter((line) => messages.includes(line.msg as string));
}

/** An error body without the id of its request, so two refusals can be compared. */
export function refusalOf(body: unknown): unknown {
  const { error } = body as { error: Record<string, unknown> };
  const { requestId: _requestId, ...rest } = error;
  return rest;
}
