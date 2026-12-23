import { and, eq } from 'drizzle-orm';
import { changePerson } from '../people/change.js';
import { deactivate } from '../people/status.js';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import { personInvites } from '../schema.js';
import { type Database } from '../sign-in.js';
import { issueLink, isWaiting, liveInviteOf, recordInvited } from './link.js';
import {
  type CancelOutcome,
  type InviteMailOutcome,
  type NewLink,
  type RelinkOutcome,
  type RelinkTried,
} from './types.js';

const NO_INVITE = { ok: false, refused: 'no_invite' } as const;

/**
 * Gives a waiting person a new link, and their first invite when they hold none: someone added
 * by hand, or reactivated after their invite was cancelled. The link before it stops working.
 */
export async function replaceInviteLink(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  personId: string,
  link: NewLink,
): Promise<RelinkOutcome> {
  let tried: RelinkTried = NO_INVITE;
  const outcome = await changePerson(db, actor, policy, personId, async ({ tx }, target) => {
    if (isWaiting(target)) {
      tried = await issueLink(tx, actor, target.row, link);
    }
    if (tried.ok) {
      await recordInvited(tx, actor, target.row.id);
    }
    return undefined;
  });
  return outcome.ok ? tried : { ok: false, refused: outcome.refused };
}

/** Deactivates the person who never signed in, which ends their invite in the same change. */
export async function cancelInvite(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  personId: string,
): Promise<CancelOutcome> {
  let found = false;
  const outcome = await changePerson(db, actor, policy, personId, async (scene, target) => {
    found = isWaiting(target) && (await liveInviteOf(scene.tx, target.row.id)) !== undefined;
    return found ? deactivate(scene, target) : undefined;
  });
  return outcome.ok && !found ? NO_INVITE : outcome;
}

/** How the mail for a link went. A link replaced in the meantime keeps its own outcome. */
export async function recordInviteMail(
  db: Database,
  link: { inviteId: string; tokenHash: string },
  outcome: InviteMailOutcome,
): Promise<void> {
  await db
    .update(personInvites)
    .set({ lastMailOutcome: outcome })
    .where(and(eq(personInvites.id, link.inviteId), eq(personInvites.tokenHash, link.tokenHash)));
}
