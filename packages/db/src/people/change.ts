import { and, asc, eq, inArray } from 'drizzle-orm';
import { recordAudit, type AuditEvent, type ScimActor, type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { findPerson, rolesOf } from './read.js';
import {
  type Outcome,
  type PeopleActor,
  type PeoplePolicy,
  type Refusal,
  type RoleHeld,
} from './types.js';
import { wholeOrganisation } from '../unit-scope.js';

const { users } = schema;

export interface Held {
  row: typeof users.$inferSelect;
  roles: RoleHeld[];
}

export interface Scene {
  tx: Transaction;
  actor: PeopleActor;
  policy: PeoplePolicy;
  me: Held;
}

export const roleNames = (person: Held): string[] => person.roles.map((held) => held.role);
export const refused = (reason: Refusal): Outcome => ({ ok: false, refused: reason });

// In id order, so two changes queue instead of deadlocking. Rows that point at these stay free.
export async function lockPeople(
  tx: Transaction,
  organisationId: string,
  ids: string[],
): Promise<Held[]> {
  const rows = await tx
    .select()
    .from(users)
    .where(and(eq(users.organisationId, organisationId), inArray(users.id, ids)))
    .orderBy(asc(users.id))
    .for('no key update');
  const roles = await rolesOf(
    tx,
    organisationId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({ row, roles: roles.get(row.id) ?? [] }));
}

// Read after the lock: someone deactivated or stripped of the role mid-request is refused.
function actorNow(people: Held[], actor: PeopleActor, policy: PeoplePolicy): Held | undefined {
  const me = people.find((person) => person.row.id === actor.id);
  const allowed = me && me.row.status !== 'deactivated' && policy.mayAct(roleNames(me));
  return allowed ? me : undefined;
}

export async function openScene(
  tx: Transaction,
  actor: PeopleActor,
  policy: PeoplePolicy,
): Promise<Scene | undefined> {
  const me = actorNow(await lockPeople(tx, actor.organisationId, [actor.id]), actor, policy);
  return me ? { tx, actor, policy, me } : undefined;
}

// Editing a profile or changing status needs no role-granting authority or person row
// for the caller. A SCIM token can run only these steps, never the role steps.
export type AccountScene = Pick<Scene, 'tx' | 'policy'> & { actor: PeopleActor | ScimActor };
export type Step<S extends AccountScene = Scene> = (
  scene: S,
  target: Held,
) => Promise<Refusal | AuditEvent | undefined>;

export async function runStep<S extends AccountScene>(scene: S, target: Held, step: Step<S>) {
  const result = await step(scene, target);
  if (typeof result === 'string') {
    return result;
  }
  if (result) {
    await recordAudit(scene.tx, scene.actor, result);
  }
  return undefined;
}

export interface Standing {
  me: Held;
  target: Held;
}
export type StandingRefusal = Extract<Refusal, 'not_allowed' | 'not_found' | 'above_actor'>;

/**
 * The actor and the person they would change, both locked and read afresh, or why they may not.
 * Every change made to a person by hand starts here, so one rule says who may change whom.
 */
export async function standingOver(
  tx: Transaction,
  actor: PeopleActor,
  policy: PeoplePolicy,
  targetId: string,
): Promise<Standing | StandingRefusal> {
  const people = await lockPeople(tx, actor.organisationId, [actor.id, targetId]);
  const me = actorNow(people, actor, policy);
  if (!me) {
    return 'not_allowed';
  }
  const target = people.find((person) => person.row.id === targetId.toLowerCase());
  if (!target) {
    return 'not_found';
  }
  return policy.mayManage(roleNames(me), roleNames(target)) ? { me, target } : 'above_actor';
}

export function changePerson(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  targetId: string,
  step: Step,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const standing = await standingOver(tx, actor, policy, targetId);
    if (typeof standing === 'string') {
      return refused(standing);
    }
    const { me, target } = standing;
    const reason = await runStep({ tx, actor, policy, me }, target, step);
    if (reason) {
      return refused(reason);
    }
    const person = await findPerson(tx, wholeOrganisation(actor.organisationId), target.row.id);
    return person ? { ok: true, person } : refused('not_found');
  });
}
