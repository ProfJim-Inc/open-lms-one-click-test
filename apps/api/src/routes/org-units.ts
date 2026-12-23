import {
  CreateOrgUnitBody,
  ListOrgUnitsQuery,
  OrgUnit,
  OrgUnitList,
  OrgUnitParams,
  UpdateOrgUnitBody,
} from '@open-lms/contracts';
import { createUnit, deleteUnit, findUnit, listUnits, updateUnit } from '@open-lms/db';
import { z } from 'zod';
import { decodeCursor, encodeCursor, UnitCursor } from '../http/cursor.js';
import { overUnits, type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { done, noUnit, toOrgUnit, UNIT, UNITS, type UseDb } from './org-tree-answers.js';

// The tree is drawn for people who may see people: across the organisation, or over some unit.
const READ = overUnits('people.read');
const CHANGE = 'org.manage';

function registerReadRoutes(api: Api, db: UseDb): void {
  /** The top of the tree, the units under one unit, or a search by name. */
  api.route({
    method: 'get',
    path: UNITS,
    access: READ,
    query: ListOrgUnitsQuery,
    response: OrgUnitList,
    handler: async ({ scope, query }) => {
      const page = await listUnits(db(), scope, {
        parentId: query.parentId,
        search: query.q,
        after: decodeCursor(UnitCursor, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noUnit();
      }
      return {
        items: page.items.map(toOrgUnit),
        nextCursor: page.next && encodeCursor(page.next),
      };
    },
  });

  /** One unit with the units above it. */
  api.route({
    method: 'get',
    path: UNIT,
    access: READ,
    params: OrgUnitParams,
    response: OrgUnit,
    handler: async ({ scope, params }) => {
      const unit = await findUnit(db(), scope, params.id);
      if (!unit) {
        throw noUnit();
      }
      return toOrgUnit(unit);
    },
  });
}

function registerChangeRoutes(api: Api, db: UseDb): void {
  api.route({
    method: 'post',
    path: UNITS,
    access: CHANGE,
    body: CreateOrgUnitBody,
    response: OrgUnit,
    status: 201,
    handler: async ({ principal, requestId, body }) => {
      const input = { name: body.name, kind: body.kind, parentId: body.parentId ?? null };
      return toOrgUnit(done(await createUnit(db(), actorOf(principal, requestId), input)).unit);
    },
  });

  /** Renames, changes the kind, moves, or any of these at once. */
  api.route({
    method: 'patch',
    path: UNIT,
    access: CHANGE,
    params: OrgUnitParams,
    body: UpdateOrgUnitBody,
    response: OrgUnit,
    handler: async ({ principal, requestId, params, body }) => {
      const actor = actorOf(principal, requestId);
      return toOrgUnit(done(await updateUnit(db(), actor, params.id, body)).unit);
    },
  });

  /** Refused while units, people, roles, sign-in mappings, rules or learning paths hang on the unit. */
  api.route({
    method: 'delete',
    path: UNIT,
    access: CHANGE,
    params: OrgUnitParams,
    response: z.undefined(),
    status: 204,
    handler: async ({ principal, requestId, params }) => {
      done(await deleteUnit(db(), actorOf(principal, requestId), params.id));
      return undefined;
    },
  });
}

export function registerOrgUnitRoutes(api: Api, db: UseDb): void {
  registerReadRoutes(api, db);
  registerChangeRoutes(api, db);
}
