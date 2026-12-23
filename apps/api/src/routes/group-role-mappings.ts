import { z } from 'zod';
import {
  GroupRoleMapping,
  GroupRoleMappingChangesBody,
  GroupRoleMappingList,
  GroupRoleMappingParams,
  NewGroupRoleMappingBody,
  Role,
  UnitRole,
} from '@open-lms/contracts';
import {
  createGroupRoleMapping,
  deleteGroupRoleMapping,
  findGroupRoleMapping,
  listGroupRoleMappings,
  updateGroupRoleMapping,
  type GroupRoleMappingRefusal,
  type GroupRoleMappingRow,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { noUnit, type UseDb } from './org-tree-answers.js';

const PATH = '/admin/group-role-mappings';
const ONE = `${PATH}/:id`;
const ACCESS = 'roles.manage';
const policy = peoplePolicy(ACCESS);

// A concurrent sign-in may have changed the caller's roles since authentication.
function policyFor(requestRoles: string[]) {
  return {
    ...policy,
    mayAssign: (roles: string[], role: string) =>
      policy.mayAssign(requestRoles, role) && policy.mayAssign(roles, role),
    mayScope: (role: string) => UnitRole.safeParse(role).success,
  };
}

const REFUSALS: Record<GroupRoleMappingRefusal['refused'], () => ApiError> = {
  not_found: () => new ApiError('not_found', 'There is no such group role mapping'),
  not_allowed: () => new ApiError('forbidden', 'You are not allowed to do this'),
  unit_not_found: noUnit,
  duplicate: () => new ApiError('conflict', 'This group already gives this role at this scope'),
  invalid_scope: () => new ApiError('validation_failed', 'This role cannot be held over a unit'),
  own_admin_role: () => refusalOf('own_admin_role'),
  last_holder: () => refusalOf('last_holder'),
};

function mappingOr(
  result: GroupRoleMappingRow | GroupRoleMappingRefusal | undefined,
): GroupRoleMappingRow {
  if (!result) {
    throw REFUSALS.not_found();
  }
  if ('refused' in result) {
    throw REFUSALS[result.refused]();
  }
  return result;
}

function toMapping(row: GroupRoleMappingRow): GroupRoleMapping {
  return {
    id: row.id,
    groupPath: row.groupPath,
    role: Role.parse(row.role),
    orgUnitId: row.orgUnitId,
    createdAt: row.createdAt.toISOString(),
  };
}

function registerCollection(api: Api, db: UseDb): void {
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: GroupRoleMappingList,
    handler: async ({ principal }) => ({
      items: (await listGroupRoleMappings(db(), principal.organisationId)).map(toMapping),
    }),
  });

  api.route({
    method: 'post',
    path: PATH,
    access: ACCESS,
    body: NewGroupRoleMappingBody,
    response: GroupRoleMapping,
    status: 201,
    handler: async ({ principal, requestId, body }) => {
      const actor = actorOf(principal, requestId);
      const result = await createGroupRoleMapping(db(), actor, policyFor(principal.roles), body);
      return toMapping(mappingOr(result));
    },
  });
}

export function registerGroupRoleMappingRoutes(api: Api, db: UseDb): void {
  registerCollection(api, db);
  api.route({
    method: 'get',
    path: ONE,
    access: ACCESS,
    params: GroupRoleMappingParams,
    response: GroupRoleMapping,
    handler: async ({ principal, params }) =>
      toMapping(mappingOr(await findGroupRoleMapping(db(), principal.organisationId, params.id))),
  });

  api.route({
    method: 'patch',
    path: ONE,
    access: ACCESS,
    params: GroupRoleMappingParams,
    body: GroupRoleMappingChangesBody,
    response: GroupRoleMapping,
    handler: async ({ principal, requestId, params, body }) => {
      const actor = actorOf(principal, requestId);
      const rules = policyFor(principal.roles);
      const result = await updateGroupRoleMapping(db(), actor, rules, params.id, body);
      return toMapping(mappingOr(result));
    },
  });

  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params: GroupRoleMappingParams,
    response: z.null(),
    status: 204,
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      mappingOr(await deleteGroupRoleMapping(db(), actor, policyFor(principal.roles), params.id));
      return null;
    },
  });
}
