import { and, eq } from 'drizzle-orm';
import { faultOf, FOREIGN_KEY_VIOLATION } from './db-fault.js';
import { openScene, roleNames, type Scene } from './people/change.js';
import { readRolesAlone } from './people/holders.js';
import { roleLossRefusal } from './people/roles.js';
import { type PeopleActor, type PeoplePolicy } from './people/types.js';
import { groupRoleMappings as mappings } from './schema.js';
import { finishMappingChange, mappingSource } from './sign-in-groups.js';
import { type Database } from './sign-in.js';

export type GroupRoleMappingRow = typeof mappings.$inferSelect;
export interface GroupRoleMappingRefusal {
  refused:
    | 'not_found'
    | 'not_allowed'
    | 'unit_not_found'
    | 'duplicate'
    | 'invalid_scope'
    | 'own_admin_role'
    | 'last_holder';
}

type Outcome = GroupRoleMappingRow | GroupRoleMappingRefusal;
type Policy = PeoplePolicy & { mayScope: (role: string) => boolean };

interface Grant {
  groupPath: string;
  role: string;
  orgUnitId?: string | null;
}

function refusalFor(
  policy: Policy,
  roles: string[],
  grant: Grant,
): GroupRoleMappingRefusal | undefined {
  if (!policy.mayAssign(roles, grant.role)) {
    return { refused: 'not_allowed' };
  }
  if (grant.orgUnitId && !policy.mayScope(grant.role)) {
    return { refused: 'invalid_scope' };
  }
  return undefined;
}

const target = (organisationId: string, id: string) =>
  and(eq(mappings.organisationId, organisationId), eq(mappings.id, id));

export async function listGroupRoleMappings(
  db: Database,
  organisationId: string,
): Promise<GroupRoleMappingRow[]> {
  return db
    .select()
    .from(mappings)
    .where(eq(mappings.organisationId, organisationId))
    .orderBy(mappings.groupPath, mappings.role, mappings.orgUnitId);
}

export async function findGroupRoleMapping(
  db: Database,
  organisationId: string,
  id: string,
): Promise<GroupRoleMappingRow | undefined> {
  const [row] = await db.select().from(mappings).where(target(organisationId, id));
  return row;
}

async function write(
  db: Database,
  actor: PeopleActor,
  policy: Policy,
  change: (scene: Scene) => Promise<Outcome>,
): Promise<Outcome> {
  try {
    return await db.transaction<Outcome>(async (tx) => {
      const scene = await openScene(tx, actor, policy);
      return scene ? change(scene) : { refused: 'not_allowed' };
    });
  } catch (err) {
    const { code, constraint } = faultOf(err);
    if (code === '23505' && constraint === 'group_role_mappings_grant_unique') {
      return { refused: 'duplicate' };
    }
    if (
      code === FOREIGN_KEY_VIOLATION &&
      constraint === 'group_role_mappings_unit_organisation_fk'
    ) {
      return { refused: 'unit_not_found' };
    }
    throw err;
  }
}

export function createGroupRoleMapping(
  db: Database,
  actor: PeopleActor,
  policy: Policy,
  input: Grant,
): Promise<Outcome> {
  return write(db, actor, policy, async ({ tx, me }) => {
    const refusal = refusalFor(policy, roleNames(me), input);
    if (refusal) {
      return refusal;
    }
    const [created] = await tx
      .insert(mappings)
      .values({ ...input, organisationId: actor.organisationId })
      .returning();
    return finishMappingChange(tx, actor, created, 'created');
  });
}

function merged(current: GroupRoleMappingRow, changes: Partial<Grant>) {
  const unit = changes.orgUnitId === undefined ? current.orgUnitId : changes.orgUnitId;
  return {
    groupPath: changes.groupPath ?? current.groupPath,
    role: changes.role ?? current.role,
    orgUnitId: unit?.toLowerCase() ?? null,
  };
}

const unchanged = (row: GroupRoleMappingRow, next: Grant) =>
  next.role === row.role && next.groupPath === row.groupPath && next.orgUnitId === row.orgUnitId;

// Only an IT admin can withdraw IT admin grants. If they keep theirs, a holder remains.
async function checkWithdrawal(scene: Scene, row: GroupRoleMappingRow) {
  const source = mappingSource(row.id);
  const held = scene.me.roles.find((grant) => grant.role === row.role);
  if (held?.sources.length === 1 && held.sources[0] === source) {
    return roleLossRefusal(scene, scene.me, row.role, source);
  }
  return undefined;
}

function edit(
  db: Database,
  actor: PeopleActor,
  policy: Policy,
  id: string,
  changes: Partial<Grant> | null,
): Promise<Outcome> {
  return write(db, actor, policy, async ({ tx, ...opened }) => {
    const where = target(actor.organisationId, id);
    const [current] = await tx.select().from(mappings).where(where).for('update');
    if (!current) {
      return { refused: 'not_found' };
    }
    const scene = { ...opened, tx, me: await readRolesAlone(tx, opened.me) };
    const roles = roleNames(scene.me);
    // Renaming a group can give its role to a different set of people.
    if (!policy.mayAssign(roles, current.role)) {
      return { refused: 'not_allowed' };
    }
    const next = changes && merged(current, changes);
    if (next && unchanged(current, next)) {
      return current;
    }
    const refused = await checkWithdrawal(scene, current);
    if (refused) {
      return { refused };
    }
    if (!next) {
      await tx.delete(mappings).where(where);
      return finishMappingChange(tx, actor, current, 'deleted');
    }
    const refusal = refusalFor(policy, roles, next);
    if (refusal) {
      return refusal;
    }
    const [updated] = await tx.update(mappings).set(next).where(where).returning();
    return finishMappingChange(tx, actor, updated, { previous: current });
  });
}

export function updateGroupRoleMapping(
  db: Database,
  actor: PeopleActor,
  policy: Policy,
  id: string,
  changes: Partial<Grant>,
): Promise<Outcome> {
  return edit(db, actor, policy, id, changes);
}

export function deleteGroupRoleMapping(
  db: Database,
  actor: PeopleActor,
  policy: Policy,
  id: string,
): Promise<Outcome> {
  return edit(db, actor, policy, id, null);
}
