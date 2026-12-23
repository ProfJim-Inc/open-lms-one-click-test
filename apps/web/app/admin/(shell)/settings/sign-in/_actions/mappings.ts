import 'server-only';
import { GroupRoleMappingParams, NewGroupRoleMappingBody, Role } from '@open-lms/contracts';
import {
  createGroupRoleMapping,
  deleteGroupRoleMapping,
  updateGroupRoleMapping,
} from '../../../../../_api/group-role-mappings';
import { changed, FAILED, reasonOf, type Refused } from './outcome';

export type MappingField = 'groupPath' | 'role';
const FIELDS: readonly MappingField[] = ['groupPath', 'role'];
const BODY = 'body.';

export interface Invalid {
  kind: 'invalid';
  fields: MappingField[];
}
export type AddResult = { kind: 'added'; id: string } | Invalid | Refused;
export type ChangeResult = { kind: 'changed' } | Refused;
export type RemoveResult = { kind: 'removed' } | Refused;

/** The fields named, or a plain failure when any of it cannot be put on a field. */
function invalidOf(names: readonly string[]): Invalid | Refused {
  const asked = names.map((name) => (name.startsWith(BODY) ? name.slice(BODY.length) : name));
  const fields = FIELDS.filter((field) => asked.includes(field));
  return fields.length > 0 && asked.every((name) => (FIELDS as readonly string[]).includes(name))
    ? { kind: 'invalid', fields }
    : FAILED;
}

/** Makes a sign-in group give a role. The group is matched exactly, so nothing is tidied. */
export async function addMapping(input: unknown): Promise<AddResult> {
  const body = NewGroupRoleMappingBody.safeParse(input);
  if (!body.success) {
    return invalidOf(body.error.issues.map((issue) => String(issue.path[0])));
  }
  const answer = await createGroupRoleMapping(body.data);
  if (!answer.ok) {
    return answer.kind === 'invalid' ? invalidOf(answer.paths) : reasonOf(answer, 'duplicate');
  }
  changed('group mapping added', answer.data.id);
  return { kind: 'added', id: answer.data.id };
}

/** Changes the role a group gives. Every argument is read again as untrusted input. */
export async function changeMappingRole(id: unknown, role: unknown): Promise<ChangeResult> {
  const params = GroupRoleMappingParams.safeParse({ id });
  const asked = Role.safeParse(role);
  if (!params.success || !asked.success) {
    return FAILED;
  }
  const answer = await updateGroupRoleMapping(params.data.id, { role: asked.data });
  if (!answer.ok) {
    return reasonOf(answer, 'change_refused');
  }
  changed('group mapping changed', params.data.id);
  return { kind: 'changed' };
}

/** Removes a mapping. People keep the role until they next sign in, or hold it another way. */
export async function removeMapping(id: unknown): Promise<RemoveResult> {
  const params = GroupRoleMappingParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const answer = await deleteGroupRoleMapping(params.data.id);
  if (!answer.ok) {
    return reasonOf(answer, 'last_admin');
  }
  changed('group mapping removed', params.data.id);
  return { kind: 'removed' };
}
