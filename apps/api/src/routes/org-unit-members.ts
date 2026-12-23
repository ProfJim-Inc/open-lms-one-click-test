import {
  ListOrgUnitMembersQuery,
  OrgUnitMemberList,
  OrgUnitMemberParams,
  OrgUnitMemberRemoved,
  OrgUnitMembership,
  OrgUnitParams,
} from '@open-lms/contracts';
import { addUnitMember, listUnitMembers, removeUnitMember } from '@open-lms/db';
import { decodeCursor, PersonCursor, personCursor } from '../http/cursor.js';
import { overUnits, type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { held, noUnit, UNIT, type HeldWords, type UseDb } from './org-tree-answers.js';

const MEMBERS = `${UNIT}/members`;
const MEMBER = `${MEMBERS}/:userId`;
const MANAGE = 'people.manage';

const WORDS: HeldWords = {
  notHeld: 'This person is not in this unit',
  heldBySource: 'A sync placed this person here. Remove them where the sync reads from.',
};

function registerListRoute(api: Api, db: UseDb): void {
  /** The people of a unit, and of the units below it when asked. */
  api.route({
    method: 'get',
    path: MEMBERS,
    access: overUnits('people.read'),
    params: OrgUnitParams,
    query: ListOrgUnitMembersQuery,
    response: OrgUnitMemberList,
    handler: async ({ scope, params, query }) => {
      const page = await listUnitMembers(db(), scope, params.id, {
        descendants: query.descendants,
        search: query.q,
        after: decodeCursor(PersonCursor, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noUnit();
      }
      const items = page.items.map(({ held: places, ...person }) => ({
        ...person,
        memberships: places.map((place) => ({
          ...place,
          addedAt: new Date(place.addedAt).toISOString(),
        })),
      }));
      return { items, nextCursor: page.next && personCursor(page.next) };
    },
  });
}

export function registerOrgUnitMemberRoutes(api: Api, db: UseDb): void {
  registerListRoute(api, db);

  /** Places a person in the unit by hand. Placing them again changes nothing. */
  api.route({
    method: 'put',
    path: MEMBER,
    access: MANAGE,
    params: OrgUnitMemberParams,
    response: OrgUnitMembership,
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      const target = { unitId: params.id, userId: params.userId };
      const added = held(await addUnitMember(db(), actor, target), WORDS);
      return { orgUnitId: params.id, source: added.source, addedAt: added.at.toISOString() };
    },
  });

  /** Removes the place given by hand; a place a sync gave stays and is named in the answer. */
  api.route({
    method: 'delete',
    path: MEMBER,
    access: MANAGE,
    params: OrgUnitMemberParams,
    response: OrgUnitMemberRemoved,
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      const target = { unitId: params.id, userId: params.userId };
      return held(await removeUnitMember(db(), actor, target), WORDS);
    },
  });
}
