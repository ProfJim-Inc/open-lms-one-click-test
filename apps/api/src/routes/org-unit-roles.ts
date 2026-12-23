import {
  GiveUnitRoleParams,
  ListUnitRoleHoldersQuery,
  OrgUnitParams,
  RemoveUnitRoleParams,
  UnitRoleGrant,
  UnitRoleHolderList,
  UnitRoleRemoved,
} from '@open-lms/contracts';
import {
  giveUnitRoleAs,
  listUnitRoleHolders,
  removeUnitRoleAs,
  wholeOrganisation,
  type PersonRefused,
} from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';
import { decodeCursor, PersonCursor, personCursor } from '../http/cursor.js';
import { type Api } from '../http/route.js';
import { actorOf, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { held, noUnit, UNIT, type HeldWords, type UseDb } from './org-tree-answers.js';

const ROLES = `${UNIT}/roles`;
const ROLE = `${ROLES}/:role/people/:userId`;
// Across the organisation only: a person who holds a role over a unit cannot hand out roles.
const MANAGE = 'roles.manage';
const IT_ADMIN = 'it_admin';

const WORDS: HeldWords = {
  notHeld: 'This person does not hold this role over this unit',
  heldBySource: 'This role was not given by hand. Remove it where it was given.',
};

// The database keeps this role off units, so there is nothing to remove; the rule still holds
// if such a row ever appears: only an IT admin takes it away.
function mayRemove(principal: Principal, role: string): void {
  if (role === IT_ADMIN && !principal.roles.includes(IT_ADMIN)) {
    throw new ApiError('forbidden', 'Only an IT admin can remove the IT admin role');
  }
}

// The rule every change to a person answers to: nobody changes a person who may do more than them.
function mayChange<T extends object>(result: T | PersonRefused): T {
  if ('personRefused' in result) {
    throw refusalOf(result.personRefused);
  }
  return result;
}

function registerListRoute(api: Api, db: UseDb): void {
  /** The people who hold a role over exactly this unit. */
  api.route({
    method: 'get',
    path: ROLES,
    access: MANAGE,
    params: OrgUnitParams,
    query: ListUnitRoleHoldersQuery,
    response: UnitRoleHolderList,
    handler: async ({ principal, params, query }) => {
      const scope = wholeOrganisation(principal.organisationId);
      const page = await listUnitRoleHolders(db(), scope, params.id, {
        after: decodeCursor(PersonCursor, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noUnit();
      }
      const items = page.items.map(({ held: grants, ...person }) => ({
        ...person,
        roles: grants.map((grant) => ({
          ...grant,
          givenAt: new Date(grant.givenAt).toISOString(),
        })),
      }));
      return { items, nextCursor: page.next && personCursor(page.next) };
    },
  });
}

export function registerUnitRoleRoutes(api: Api, db: UseDb): void {
  const policy = peoplePolicy(MANAGE);
  registerListRoute(api, db);

  /** Gives a role over the unit and everything below it. Only roles that can be held over a unit. */
  api.route({
    method: 'put',
    path: ROLE,
    access: MANAGE,
    params: GiveUnitRoleParams,
    response: UnitRoleGrant,
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      const target = { unitId: params.id, userId: params.userId, role: params.role };
      const given = held(mayChange(await giveUnitRoleAs(db(), actor, policy, target)), WORDS);
      return { role: params.role, source: given.source, givenAt: given.at.toISOString() };
    },
  });

  /** Removes the role given by hand; what another source gave stays and is named in the answer. */
  api.route({
    method: 'delete',
    path: ROLE,
    access: MANAGE,
    params: RemoveUnitRoleParams,
    response: UnitRoleRemoved,
    handler: async ({ principal, requestId, params }) => {
      mayRemove(principal, params.role);
      const actor = actorOf(principal, requestId);
      const target = { unitId: params.id, userId: params.userId, role: params.role };
      return held(mayChange(await removeUnitRoleAs(db(), actor, policy, target)), WORDS);
    },
  });
}
