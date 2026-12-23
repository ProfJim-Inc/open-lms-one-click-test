import { and, eq, isNull } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changePerson, roleNames, type Held, type Scene, type Step } from './change.js';
import { isLastActiveHolder, readRolesAlone } from './holders.js';
import { type Outcome, type PeopleActor, type PeoplePolicy } from './types.js';

const { roleAssignments } = schema;

// Only rows with this source are ever removed here.
const BY_HAND = 'manual';

function giveStep(role: string): Step {
  return async ({ tx, me, policy }, target) => {
    if (!policy.mayAssign(roleNames(me), role)) {
      return 'role_above_actor';
    }
    if (target.row.status === 'deactivated') {
      return 'deactivated';
    }
    const given = await tx
      .insert(roleAssignments)
      .values({
        organisationId: target.row.organisationId,
        userId: target.row.id,
        role,
        source: BY_HAND,
      })
      .onConflictDoNothing()
      .returning({ id: roleAssignments.id });
    return given.length > 0
      ? { action: 'role.given', targetId: target.row.id, details: { role } }
      : undefined;
  };
}

export function giveRole(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
  role: string,
): Promise<Outcome> {
  return changePerson(db, actor, policy, id, giveStep(role));
}

// Asked only when the person would stop holding the role, not when another source still gives it.
export async function roleLossRefusal(
  scene: Scene,
  target: Held,
  role: string,
  withdrawnSource?: string,
): Promise<'own_admin_role' | 'last_holder' | undefined> {
  const { tx, me, policy } = scene;
  const left = roleNames(target).filter((name) => name !== role);
  if (target.row.id === me.row.id && !policy.canManageRoles(left)) {
    return 'own_admin_role';
  }
  if (
    role === policy.protectedRole &&
    (await isLastActiveHolder(tx, target, role, withdrawnSource))
  ) {
    return 'last_holder';
  }
  return undefined;
}

function removeStep(role: string): Step {
  return async (scene, person) => {
    if (!scene.policy.mayAssign(roleNames(scene.me), role)) {
      return 'role_above_actor';
    }
    // A mapping that also gives the role may be going at this moment.
    const target =
      role === scene.policy.protectedRole ? await readRolesAlone(scene.tx, person) : person;
    const sources = target.roles.find((held) => held.role === role)?.sources ?? [];
    if (!sources.includes(BY_HAND)) {
      return undefined;
    }
    const refusal = sources.length === 1 ? await roleLossRefusal(scene, target, role) : undefined;
    if (refusal) {
      return refusal;
    }
    await scene.tx
      .delete(roleAssignments)
      .where(
        and(
          eq(roleAssignments.userId, target.row.id),
          eq(roleAssignments.role, role),
          eq(roleAssignments.source, BY_HAND),
          isNull(roleAssignments.orgUnitId),
        ),
      );
    return { action: 'role.removed', targetId: target.row.id, details: { role } };
  };
}

export function removeRole(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
  role: string,
): Promise<Outcome> {
  return changePerson(db, actor, policy, id, removeStep(role));
}
