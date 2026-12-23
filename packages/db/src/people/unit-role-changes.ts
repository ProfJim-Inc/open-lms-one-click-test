import { heldChange } from '../held-by-hand.js';
import {
  giveUnitRole,
  removeUnitRole,
  type Added,
  type HeldRefusal,
  type Removed,
  type RoleTarget,
} from '../org-unit-held.js';
import { type Database } from '../sign-in.js';
import { standingOver } from './change.js';
import { type PeopleActor, type PeoplePolicy, type Refusal } from './types.js';

/** Refused by the rule on who may change whom, before the unit was looked at. */
export interface PersonRefused {
  personRefused: Extract<Refusal, 'not_allowed' | 'above_actor'>;
}

type UnitRoleChange<T> = (
  db: Database,
  actor: PeopleActor,
  target: RoleTarget,
) => Promise<T | HeldRefusal>;

interface Asked {
  actor: PeopleActor;
  policy: PeoplePolicy;
  target: RoleTarget;
}

// In one transaction with the change, so the roles the rule read still hold when it is written.
function asActor<T>(db: Database, { actor, policy, target }: Asked, change: UnitRoleChange<T>) {
  return heldChange<T | PersonRefused>(db, async (tx) => {
    const standing = await standingOver(tx, actor, policy, target.userId);
    // A person who is not there is answered by the change itself, after the unit.
    if (standing === 'not_allowed' || standing === 'above_actor') {
      return { personRefused: standing };
    }
    return change(tx, actor, target);
  });
}

/** Gives a role over a unit by hand, to a person the actor may change. */
export const giveUnitRoleAs = (
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  target: RoleTarget,
): Promise<Added | HeldRefusal | PersonRefused> =>
  asActor(db, { actor, policy, target }, giveUnitRole);

/** Removes a role over a unit given by hand, from a person the actor may change. */
export const removeUnitRoleAs = (
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  target: RoleTarget,
): Promise<Removed | HeldRefusal | PersonRefused> =>
  asActor(db, { actor, policy, target }, removeUnitRole);
