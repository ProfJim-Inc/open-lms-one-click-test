import { and, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import { organisations, personInvites, roleAssignments, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { isLive } from './end.js';
import { type AcceptedLink, type InviteSummary, type OpenInvite } from './types.js';

/**
 * The invite a link leads to, while it works: not cancelled, not run out, and the person has not
 * signed in or been deactivated. Why a link does not work is not told apart.
 */
export async function findOpenInvite(
  db: Database,
  tokenHash: string,
  now: Date,
): Promise<OpenInvite | undefined> {
  const [found] = await db
    .select({
      inviteId: personInvites.id,
      personId: users.id,
      organisationId: users.organisationId,
      organisationName: organisations.name,
      email: users.email,
    })
    .from(personInvites)
    .innerJoin(users, eq(users.id, personInvites.userId))
    .innerJoin(organisations, eq(organisations.id, users.organisationId))
    .where(
      and(
        eq(personInvites.tokenHash, tokenHash),
        isLive,
        gt(personInvites.expiresAt, now),
        eq(users.status, 'invited'),
        isNull(users.externalId),
      ),
    );
  if (!found) {
    return undefined;
  }
  const roles = await db
    .select({ role: roleAssignments.role, orgUnitId: roleAssignments.orgUnitId })
    .from(roleAssignments)
    .where(eq(roleAssignments.userId, found.personId));
  return { ...found, roles };
}

/**
 * The invite a link led to, once the person has come in through it. Only whoever holds the whole
 * link can ask, and only ids are read: nothing here says who the person is.
 */
export async function findAcceptedInvite(
  db: Database,
  tokenHash: string,
): Promise<AcceptedLink | undefined> {
  const [found] = await db
    .select({ inviteId: personInvites.id, personId: personInvites.userId })
    .from(personInvites)
    .where(and(eq(personInvites.tokenHash, tokenHash), isNotNull(personInvites.acceptedAt)));
  return found;
}

/** The invite each of these people is waiting on, in one read however many they are. */
export async function invitesOf(
  db: Database,
  organisationId: string,
  personIds: string[],
): Promise<Map<string, InviteSummary>> {
  const held = new Map<string, InviteSummary>();
  if (personIds.length === 0) {
    return held;
  }
  const rows = await db
    .select({
      userId: personInvites.userId,
      sentAt: personInvites.lastSentAt,
      expiresAt: personInvites.expiresAt,
      sendCount: personInvites.sendCount,
      mail: personInvites.lastMailOutcome,
    })
    .from(personInvites)
    .innerJoin(users, eq(users.id, personInvites.userId))
    .where(
      and(
        eq(personInvites.organisationId, organisationId),
        inArray(personInvites.userId, personIds),
        isLive,
        // Someone who has signed in or was deactivated is not waiting on a link any more.
        eq(users.status, 'invited'),
        isNull(users.externalId),
      ),
    );
  for (const { userId, ...summary } of rows) {
    held.set(userId, summary);
  }
  return held;
}

export async function organisationNameOf(
  db: Database,
  organisationId: string,
): Promise<string | undefined> {
  const [found] = await db
    .select({ name: organisations.name })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  return found?.name;
}
