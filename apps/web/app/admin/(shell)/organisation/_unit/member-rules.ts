import type { OrgUnitMember } from '@open-lms/contracts';
import { BY_HAND } from '../_actions/rules';

type Places = Pick<OrgUnitMember, 'memberships'>;

const sourcesIn = ({ memberships }: Places, unitId: string): string[] =>
  memberships.filter((held) => held.orgUnitId === unitId).map((held) => held.source);

/**
 * Whether someone placed the person in this unit by hand. The API removes only that place, so
 * removing is offered only where there is one: not for a sync's place, nor one in a unit below.
 */
export const placedByHand = (member: Places, unitId: string): boolean =>
  sourcesIn(member, unitId).includes(BY_HAND);

/** What else placed the person in this unit, and so keeps them there after a removal by hand. */
export const alsoPlacedBy = (member: Places, unitId: string): string[] => [
  ...new Set(sourcesIn(member, unitId).filter((source) => source !== BY_HAND)),
];
