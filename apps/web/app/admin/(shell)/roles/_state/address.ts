import { PeopleQuery, ROLES, type Role } from '@open-lms/contracts';
import { z } from 'zod';
import { readParam, type AddressParams } from '../../../_list/search-state';
import { toApiQuery } from '../../people/_list/list-state';

export const ROLES_PATH = '/admin/roles';
export const COUNT_LIMIT = 100;

/** Everything that decides what the roles page shows. It lives in the address. */
export interface RolesState {
  /** The role whose holders are listed. */
  role: Role;
  /** The API's cursor for that list; null on the first page. */
  after: string | null;
  /** The unit whose managers are listed, if one was chosen. */
  unit: string | null;
}

const UnitId = z.guid().toLowerCase();
const RoleName = z.enum(ROLES);

/** A mistyped address still shows the page: anything the API would refuse is dropped. */
export function parseRolesState(params: AddressParams): RolesState {
  const role = readParam(RoleName, params.role) ?? ROLES[0];
  const after = readParam(PeopleQuery.shape.cursor.unwrap(), params.after);
  return { role, after, unit: readParam(UnitId, params.unit) };
}

/** The address of the page in this state. The first role and the first page are left out. */
export function rolesHref(state: RolesState): string {
  const entries: [string, string | null][] = [
    ['role', state.role === ROLES[0] ? null : state.role],
    ['after', state.after],
    ['unit', state.unit],
  ];
  const kept = entries.filter((entry): entry is [string, string] => entry[1] !== null);
  const query = new URLSearchParams(kept).toString();
  return query === '' ? ROLES_PATH : `${ROLES_PATH}?${query}`;
}

/** The id of the part of the page that lists who manages one unit, so a link can land on it. */
export const UNIT_MANAGERS_ID = 'managers-over-a-unit';

/** The address of the managers of one unit, for a link from somewhere else. */
export const unitManagersHref = (unit: string): string =>
  `${rolesHref({ role: ROLES[0], after: null, unit })}#${UNIT_MANAGERS_ID}`;

/** The people list query for one page of a role's holders. */
export const holdersQuery = (state: RolesState): string =>
  toApiQuery({ q: null, status: null, role: state.role, after: state.after });

/** The query that counts a role's holders, up to one full page. */
export const countQuery = (role: Role): string =>
  new URLSearchParams({ role, limit: String(COUNT_LIMIT) }).toString();
