import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { policy, seedActor } from '../../__tests__/people.js';
import { openRealPostgres } from '../../__tests__/real-postgres.js';
import { openTestDb, seedOrganisation, type TestDb } from '../../__tests__/test-db.js';
import { type PeopleActor } from '../../people/types.js';
import { personInvites, users } from '../../schema.js';
import { createInvites } from '../create.js';
import { type InviteBatch, type InvitedRow, type InviteRules } from '../types.js';

export { seedActor };
export const REAL_URL = process.env.TEST_POSTGRES_URL;
export const RULES: InviteRules = { people: policy('people'), roles: policy('roles') };
export const NOW = new Date('2026-12-21T10:00:00.000Z');
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const MINUTE_MS = 60_000;
export const later = (ms: number): Date => new Date(NOW.getTime() + ms);

export interface World {
  db: TestDb;
  close: () => Promise<void>;
}

/** The server CI and a developer point `TEST_POSTGRES_URL` at, or the in-process one without it. */
export async function openWorld(): Promise<World> {
  if (!REAL_URL) {
    return openTestDb();
  }
  const real = await openRealPostgres(REAL_URL, 'invites');
  // Both drivers run the same queries; only the seeds' parameter type tells them apart.
  return { db: real.db as unknown as TestDb, close: real.close };
}

let made = 0;
export const anAddress = (): string => `invited${++made}-${crypto.randomUUID()}@example.com`;
/** A stand-in for the hash of a link: any 64 hex characters, different each time. */
export const aHash = (): string => createHash('sha256').update(crypto.randomUUID()).digest('hex');

export interface Scene {
  org: string;
  admin: PeopleActor;
  itAdmin: PeopleActor;
}

export async function seedScene(db: TestDb): Promise<Scene> {
  const org = await seedOrganisation(db);
  return {
    org,
    admin: await seedActor(db, org, 'admin'),
    itAdmin: await seedActor(db, org, 'it_admin'),
  };
}

export const batchOf = (emails: string[], extra: Partial<InviteBatch> = {}): InviteBatch => ({
  invites: emails.map((email) => ({ email, tokenHash: aHash() })),
  now: NOW,
  expiresAt: later(WEEK_MS),
  minGapMs: MINUTE_MS,
  ...extra,
});

type Invited = Extract<InvitedRow, { outcome: 'invited' }>;

/** One person invited by the admin, with the hash of the link they hold. */
export async function inviteOne(db: TestDb, by: PeopleActor, extra: Partial<InviteBatch> = {}) {
  const batch = batchOf([anAddress()], extra);
  const outcome = await createInvites(db, by, RULES, batch);
  if (!outcome.ok || outcome.rows[0].outcome !== 'invited') {
    throw new Error('the invite was not made');
  }
  return { ...(outcome.rows[0] as Invited), tokenHash: batch.invites[0].tokenHash };
}

export const inviteRows = (db: TestDb, userId: string) =>
  db.select().from(personInvites).where(eq(personInvites.userId, userId));

export async function peopleIn(db: TestDb, organisationId: string): Promise<number> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.organisationId, organisationId));
  return rows.length;
}
