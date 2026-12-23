import 'server-only';
import {
  ListOrgUnitsQuery,
  type OrgUnit,
  type OrgUnitList,
  type OrgUnitMemberList,
  type UnitRoleHolderList,
} from '@open-lms/contracts';
import { z } from 'zod';
import type { ApiResult } from '../../../../_api/admin-call';
import { fetchManagers, fetchMembers, fetchUnit, fetchUnits } from '../../../../_api/org-units';
import { answerOf, type Answer } from './answer';

const Id = z.guid();
const { cursor: Cursor, q: Search } = ListOrgUnitsQuery.shape;

const Query = z.discriminatedUnion('view', [
  z.strictObject({ view: z.literal('units'), parent: Id.optional(), q: Search, cursor: Cursor }),
  z.strictObject({ view: z.literal('unit'), id: Id }),
  z.strictObject({
    view: z.literal('members'),
    id: Id,
    below: z.literal('true').optional(),
    q: Search,
    cursor: Cursor,
  }),
  z.strictObject({ view: z.literal('managers'), id: Id, cursor: Cursor }),
]);
type Query = z.infer<typeof Query>;

export type DataOf = OrgUnitList | OrgUnit | OrgUnitMemberList | UnitRoleHolderList;

function ask(query: Query): Promise<ApiResult<DataOf>> {
  switch (query.view) {
    case 'units':
      return fetchUnits({ parentId: query.parent, q: query.q, cursor: query.cursor });
    case 'unit':
      return fetchUnit(query.id);
    case 'members':
      return fetchMembers(query.id, {
        descendants: query.below === 'true',
        q: query.q,
        cursor: query.cursor,
      });
    default:
      return fetchManagers(query.id, query.cursor ?? null);
  }
}

/** One read the browser asks for while the page is open: units, one unit, people or managers. */
export async function readData(params: URLSearchParams): Promise<Answer<DataOf>> {
  const query = Query.safeParse(Object.fromEntries(params));
  if (!query.success) {
    return { ok: false, problem: 'error', requestId: null };
  }
  return answerOf(await ask(query.data));
}
