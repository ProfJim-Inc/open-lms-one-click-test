import 'server-only';
import { ListOrgUnitsQuery, type OrgUnitKind } from '@open-lms/contracts';
import { fetchUnits } from '../../../../_api/org-units';
import { NOTHING, PICK_LIMIT, searchFor, startFor, type Found } from '../../people/_pick/find';

export interface UnitPick {
  id: string;
  name: string;
  kind: OrgUnitKind;
  /** The units above it, from the top, as "Sales / North". Empty at the top. */
  path: string;
}

const UnitSearch = ListOrgUnitsQuery.shape.q.unwrap();
const UnitCursor = ListOrgUnitsQuery.shape.cursor.unwrap();

/** A page of units whose name holds the text, or the top ones before anything is typed. */
export async function findUnits(text: unknown, after: unknown): Promise<Found<UnitPick>> {
  const search = searchFor(UnitSearch, text);
  if (search === null) {
    return NOTHING;
  }
  const start = startFor(UnitCursor, after);
  if (start === null) {
    return { kind: 'failed' };
  }
  const answer = await fetchUnits({ ...search, ...start, limit: PICK_LIMIT });
  if (!answer.ok) {
    return { kind: 'failed' };
  }
  const items = answer.data.items.map((unit) => ({
    id: unit.id,
    name: unit.name,
    kind: unit.kind,
    path: unit.path.map((step) => step.name).join(' / '),
  }));
  return { kind: 'found', items, next: answer.data.nextCursor };
}
