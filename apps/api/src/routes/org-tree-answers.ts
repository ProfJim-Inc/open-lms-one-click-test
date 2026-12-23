import { type ErrorDetail, type OrgUnit } from '@open-lms/contracts';
import {
  schema,
  type Database,
  type HeldRefusal,
  type UnitInUse,
  type UnitRefusal,
  type UnitRow,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { PERSON_DEACTIVATED } from '../people/answer.js';

/** The database, asked for when a request needs it, so the routes exist even before it is wired. */
export type UseDb = () => Database;

export const UNITS = '/org-units';
export const UNIT = '/org-units/:id';

export const noUnit = (): ApiError => new ApiError('not_found', 'There is no such unit');
const noPerson = (): ApiError => new ApiError('not_found', 'There is no such person');
const conflict = (message: string, details?: ErrorDetail[]): ApiError =>
  new ApiError('conflict', message, details);

export const toOrgUnit = (row: UnitRow): OrgUnit => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

// Says what still hangs on the unit, so the caller knows what to move or remove first.
function inUse({ children, members, roles, mappings, rules, paths }: UnitInUse): ApiError {
  const counted: [string, number, string][] = [
    ['children', children, 'Units directly under it'],
    ['members', members, 'People in it'],
    ['roles', roles, 'Roles held over it'],
    ['mappings', mappings, 'Sign-in group mappings'],
    ['rules', rules, 'Enrolment rules set on it, listed under their course'],
    ['paths', paths, 'Learning paths given to it'],
  ];
  const details = counted
    .filter(([, count]) => count > 0)
    .map(([path, count, label]) => ({ path, message: `${label}: ${count}` }));
  return conflict('This unit is still in use. Move or remove what is in it first.', details);
}

const UNIT_REFUSALS: Record<UnitRefusal['refused'], (refusal: UnitRefusal) => ApiError> = {
  not_found: noUnit,
  parent_not_found: () =>
    new ApiError('not_found', 'There is no such parent unit', [
      { path: 'body.parentId', message: 'No unit has this id' },
    ]),
  synced: () => conflict('This unit is kept by a sync and cannot be changed or deleted by hand'),
  name_taken: () =>
    conflict('Another unit in the same place already has this name', [
      { path: 'body.name', message: 'This name is taken' },
    ]),
  division_under_team: () => conflict('A division cannot sit under a team'),
  holds_division: () => conflict('A unit that holds a division cannot become a team'),
  inside_itself: () => conflict('A unit cannot be moved under itself or under a unit below it'),
  // Named, so a screen can tell this from a tree that is busy, and say the limit.
  too_deep: () =>
    conflict(`The tree can be at most ${schema.MAX_ORG_UNIT_LEVELS} levels deep`, [
      { path: 'depth', message: String(schema.MAX_ORG_UNIT_LEVELS) },
    ]),
  in_use: ({ inUse: counts }) =>
    inUse(counts ?? { children: 0, members: 0, roles: 0, mappings: 0, rules: 0, paths: 0 }),
  busy: () => conflict('The tree is being changed by someone else right now. Try again.'),
};

/** The result of a change to the tree, or the error that says why it was refused. */
export function done<T extends object>(result: T | UnitRefusal): T {
  if ('refused' in result) {
    throw UNIT_REFUSALS[result.refused](result);
  }
  return result;
}

export interface HeldWords {
  /** Nothing made by hand or by a source is there to remove. */
  notHeld: string;
  /** Only a source put it there. */
  heldBySource: string;
}

function heldRefusal({ refused, sources = [] }: HeldRefusal, words: HeldWords): ApiError {
  switch (refused) {
    case 'unit_not_found':
      return noUnit();
    case 'person_not_found':
      return noPerson();
    case 'deactivated':
      return conflict(PERSON_DEACTIVATED);
    case 'not_held':
      return new ApiError('not_found', words.notHeld);
    case 'held_by_source':
      return conflict(
        words.heldBySource,
        sources.map((source) => ({ path: 'source', message: source })),
      );
    case 'busy':
      return conflict('Someone else is changing this unit or person right now. Try again.');
  }
}

/** The result of placing, giving or removing, or the error that says why it was refused. */
export function held<T extends object>(result: T | HeldRefusal, words: HeldWords): T {
  if ('refused' in result) {
    throw heldRefusal(result, words);
  }
  return result;
}
