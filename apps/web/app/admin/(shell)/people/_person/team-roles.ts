import 'server-only';
import { PersonParams, type Permission, type PersonUnitRole } from '@open-lms/contracts';
import { fetchPersonUnitRoles } from '../../../../_api/people';

export type TeamRolesView =
  | { kind: 'held'; items: PersonUnitRole[]; more: boolean }
  /** They could not be read just now. The rest of the person's page is still shown. */
  | { kind: 'problem' };

const MANAGE_ROLES: Permission = 'roles.manage';

/**
 * The roles a person holds over teams, for a viewer who manages roles. Null for anyone else:
 * the API would refuse them, so they are not asked for and nothing is said.
 */
export async function loadTeamRoles(
  viewer: { permissions: readonly Permission[] },
  rawId: unknown,
): Promise<TeamRolesView | null> {
  const params = PersonParams.safeParse({ id: rawId });
  if (!viewer.permissions.includes(MANAGE_ROLES) || !params.success) {
    return null;
  }
  const answer = await fetchPersonUnitRoles(params.data.id);
  return answer.ok ? { kind: 'held', ...answer.data } : { kind: 'problem' };
}
