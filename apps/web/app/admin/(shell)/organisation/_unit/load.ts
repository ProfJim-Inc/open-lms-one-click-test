import 'server-only';
import type {
  OrgUnit,
  OrgUnitList,
  OrgUnitMemberList,
  UnitRoleHolderList,
} from '@open-lms/contracts';
import { z } from 'zod';
import { fetchManagers, fetchMembers, fetchUnit, fetchUnits } from '../../../../_api/org-units';
import { answerOf, problemOf, type Answer, type Problem } from '../_data/answer';

export type UnitView =
  | { kind: 'none' }
  | { kind: 'problem'; problem: Problem; requestId: string | null }
  | {
      kind: 'unit';
      unit: OrgUnit;
      members: Answer<OrgUnitMemberList>;
      /** Null for a person who may not see who holds roles. */
      managers: Answer<UnitRoleHolderList> | null;
    };

/** The first page of the top of the tree, as far as the person may see. */
export const loadTop = async (): Promise<Answer<OrgUnitList>> => answerOf(await fetchUnits({}));

/** The unit an address names, with the first page of its people and managers. */
export async function loadUnitView(asked: unknown, seesManagers: boolean): Promise<UnitView> {
  if (asked === undefined) {
    return { kind: 'none' };
  }
  const id = z.guid().safeParse(asked);
  if (!id.success) {
    return { kind: 'problem', problem: 'not_found', requestId: null };
  }
  const [unit, members, managers] = await Promise.all([
    fetchUnit(id.data),
    fetchMembers(id.data, {}),
    seesManagers ? fetchManagers(id.data, null) : null,
  ]);
  if (!unit.ok) {
    return { kind: 'problem', ...problemOf(unit) };
  }
  return {
    kind: 'unit',
    unit: unit.data,
    members: answerOf(members),
    managers: managers && answerOf(managers),
  };
}
