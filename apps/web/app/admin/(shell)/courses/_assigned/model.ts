import type { EnrolmentRule, EnrolmentRuleTarget } from '@open-lms/contracts';
import type { Audience } from '../_actions/assign';
import { ASSIGN_COPY as C } from './assign-copy';

/** One group or team that gets the course, as its row shows it. */
export interface AssignedRow {
  id: string;
  name: string;
  caption: string;
}

export function toAssignedRow({ id, target }: EnrolmentRule): AssignedRow {
  if (target.kind === 'organisation') {
    return { id, name: C.everyone, caption: C.everyoneCaption };
  }
  if (target.kind === 'group') {
    return { id, name: target.name, caption: C.group };
  }
  return { id, name: target.name, caption: target.includeDescendants ? C.teamBelow : C.teamAlone };
}

/** Who a rule covers. A group has nothing below it, so the choice counts for a team only. */
export const targetOf = (audience: Audience, includeBelow: boolean): EnrolmentRuleTarget =>
  audience.kind === 'group'
    ? { kind: 'group', groupId: audience.id }
    : { kind: 'unit', orgUnitId: audience.id, includeDescendants: includeBelow };
