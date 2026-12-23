import 'server-only';
import type { OrgUnit, UnitRoleHolder } from '@open-lms/contracts';
import type { ApiFailure } from '../../../../_api/admin-call';
import { fetchUnit, fetchUnits } from '../../../../_api/org-units';
import { fetchUnitRoleHolders } from '../../../../_api/unit-roles';
import { problemOf, type ListProblem } from '../../../_list/problem';

/** One page holds every manager of a unit in all but the largest organisations. */
export const UNIT_HOLDERS_LIMIT = 100;

export type UnitView =
  | {
      kind: 'unit';
      unit: OrgUnit;
      /** Only those who hold manager there; other rows a newer API lists are left out. */
      managers: UnitRoleHolder[];
      /** True when there are more managers than one page holds. */
      more: boolean;
    }
  /** No such unit, or not one the viewer may see. */
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

const MANAGER = 'manager';

const managersOf = (holders: readonly UnitRoleHolder[]): UnitRoleHolder[] =>
  holders.filter((holder) => holder.roles.some((grant) => grant.role === MANAGER));

const notShown = (failure: ApiFailure): UnitView =>
  failure.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(failure) };

/** A unit and who manages it, or why that could not be read. */
export async function loadUnit(id: string): Promise<UnitView> {
  const [unit, holders] = await Promise.all([
    fetchUnit(id),
    fetchUnitRoleHolders(id, UNIT_HOLDERS_LIMIT),
  ]);
  if (!unit.ok) {
    return notShown(unit);
  }
  if (!holders.ok) {
    return notShown(holders);
  }
  return {
    kind: 'unit',
    unit: unit.data,
    managers: managersOf(holders.data.items),
    more: holders.data.nextCursor !== null,
  };
}

/** True when the organisation has no unit at all. False when that could not be read. */
export async function hasNoUnits(): Promise<boolean> {
  const first = await fetchUnits({ limit: 1 });
  return first.ok && first.data.items.length === 0;
}
