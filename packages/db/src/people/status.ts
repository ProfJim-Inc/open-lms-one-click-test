import { eq, sql } from 'drizzle-orm';
import { cancelLiveInvite } from '../invites/end.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changePerson, type AccountScene, type Step } from './change.js';
import { isLastActiveHolder } from './holders.js';
import { type Outcome, type PeopleActor, type PeoplePolicy } from './types.js';

const { users } = schema;

export const deactivate: Step<AccountScene> = async ({ tx, actor, policy }, target) => {
  if (actor.type !== 'scim_token' && target.row.id === actor.id.toLowerCase()) {
    return 'self';
  }
  if (target.row.status === 'deactivated') {
    return undefined;
  }
  if (await isLastActiveHolder(tx, target, policy.protectedRole)) {
    return 'last_holder';
  }
  await tx
    .update(users)
    .set({ status: 'deactivated', deactivatedAt: sql`now()` })
    .where(eq(users.id, target.row.id));
  // Otherwise reactivating them would bring a link back that nobody sent again.
  await cancelLiveInvite(tx, target.row.id);
  return { action: 'person.deactivated', targetId: target.row.id, details: {} };
};

export function deactivatePerson(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
): Promise<Outcome> {
  return changePerson(db, actor, policy, id, deactivate);
}

export const reactivate: Step<AccountScene> = async ({ tx }, target) => {
  if (target.row.status !== 'deactivated') {
    return undefined;
  }
  // The sign-in id is the only trace of an earlier sign-in, so it decides what they return to.
  const status = target.row.externalId === null ? 'invited' : 'active';
  await tx
    .update(users)
    .set({ status, deactivatedAt: null, scimDeletedAt: null })
    .where(eq(users.id, target.row.id));
  return { action: 'person.reactivated', targetId: target.row.id, details: { status } };
};

export function reactivatePerson(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
): Promise<Outcome> {
  return changePerson(db, actor, policy, id, reactivate);
}
