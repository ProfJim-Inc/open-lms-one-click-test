import {
  Person,
  PersonParams,
  PersonRoleGiven,
  PersonRoleParams,
  PersonUnitRoleList,
} from '@open-lms/contracts';
import {
  deactivatePerson,
  giveRole,
  listUnitRolesOf,
  reactivatePerson,
  removeRole,
  signInIdOf,
  type Database,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { shownPerson } from '../invites/shown.js';
import { actorOf, NO_SUCH_PERSON, personOr } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { signInCodeFor, type CodeSetup } from '../people/sign-in-code.js';

const MANAGE_PEOPLE = 'people.manage';
const MANAGE_ROLES = 'roles.manage';

function registerStatus(api: Api, db: () => Database): void {
  const policy = peoplePolicy(MANAGE_PEOPLE);

  api.route({
    method: 'post',
    path: '/people/:id/deactivate',
    access: MANAGE_PEOPLE,
    params: PersonParams,
    response: Person,
    handler: async ({ principal, requestId, params }) =>
      personOr(await deactivatePerson(db(), actorOf(principal, requestId), policy, params.id)),
  });

  api.route({
    method: 'post',
    path: '/people/:id/reactivate',
    access: MANAGE_PEOPLE,
    params: PersonParams,
    response: Person,
    handler: async ({ principal, requestId, params }) =>
      personOr(await reactivatePerson(db(), actorOf(principal, requestId), policy, params.id)),
  });
}

function registerRoles(api: Api, db: () => Database, setup: CodeSetup): void {
  const policy = peoplePolicy(MANAGE_ROLES);
  const ROLE_PATH = '/people/:id/roles/:role';

  api.route({
    method: 'put',
    path: ROLE_PATH,
    access: MANAGE_ROLES,
    params: PersonRoleParams,
    response: PersonRoleGiven,
    handler: async ({ principal, requestId, params, log }) => {
      const actor = actorOf(principal, requestId);
      const outcome = await giveRole(db(), actor, policy, params.id, params.role);
      const person = await shownPerson(db(), principal.organisationId, outcome);
      const signInCode = await signInCodeFor(setup, log, {
        personId: person.id,
        email: person.email,
        role: params.role,
        signInId: () => signInIdOf(db(), principal.organisationId, person.id),
      });
      return signInCode ? { ...person, signInCode } : person;
    },
  });

  // A role a sync or the first setup also gave is still held: 200, with the sources that remain.
  api.route({
    method: 'delete',
    path: ROLE_PATH,
    access: MANAGE_ROLES,
    params: PersonRoleParams,
    response: Person,
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      const outcome = await removeRole(db(), actor, policy, params.id, params.role);
      return shownPerson(db(), principal.organisationId, outcome);
    },
  });
}

function registerUnitRoles(api: Api, db: () => Database): void {
  /**
   * The units a person holds a role over. For the people who give those roles: the same
   * permission as the list of a unit's role holders.
   */
  api.route({
    method: 'get',
    path: '/people/:id/unit-roles',
    access: MANAGE_ROLES,
    params: PersonParams,
    response: PersonUnitRoleList,
    handler: async ({ principal, params }) => {
      const held = await listUnitRolesOf(db(), principal.organisationId, params.id);
      if (!held) {
        throw new ApiError('not_found', NO_SUCH_PERSON);
      }
      return held;
    },
  });
}

export function registerPeopleAccessRoutes(api: Api, db: () => Database, setup: CodeSetup): void {
  registerStatus(api, db);
  registerRoles(api, db, setup);
  registerUnitRoles(api, db);
}
