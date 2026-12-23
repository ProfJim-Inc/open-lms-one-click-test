import type { OrgUnit, OrgUnitMember, UnitRoleHolder } from '@open-lms/contracts';
import { ROLE_LABELS } from '../../../_menu/access';
import { BY_HAND } from '../_actions/rules';
import { sourceName } from './org-tree';

export const PEOPLE_COPY = {
  title: 'People',
  search: 'Search people in this unit',
  below: 'Include units below',
  empty: 'No one is in this unit yet.',
  emptyBelow: 'No one is in this unit or the units below.',
  notFound: 'No one here matches this search.',
  more: 'Show more people',
  list: 'People in this unit',
  loading: 'Loading people',
};

export const MANAGERS_COPY = {
  title: 'Managers',
  hint: 'They see the people and progress of this unit and every unit below. People who manage a unit above also see it, and are not listed here.',
  empty: 'No one manages this unit.',
  more: 'Show more managers',
  list: 'Managers of this unit',
  change: 'Change managers on the Roles page',
};

export const personName = (person: { displayName: string | null; email: string }): string =>
  person.displayName ?? person.email;

/** The units a person is in, for a list that also covers the units below. */
export function memberPlaces(
  member: OrgUnitMember,
  unit: OrgUnit,
  known: Readonly<Record<string, OrgUnit>>,
): string {
  const ids = [...new Set(member.memberships.map((held) => held.orgUnitId))];
  const names = ids.map((id) => (id === unit.id ? unit.name : known[id]?.name));
  const named = names.filter((name) => name !== undefined);
  return named.length === names.length ? `In ${named.join(', ')}` : 'In a unit below';
}

/** Where a place or a role came from, when no one gave it by hand. */
export function givenBy(sources: readonly string[]): string | null {
  const others = [...new Set(sources)].filter((source) => source !== BY_HAND);
  return others.length === 0 ? null : `Kept by ${others.map(sourceName).join(' and ')}`;
}

const isRole = (role: string): role is keyof typeof ROLE_LABELS => Object.hasOwn(ROLE_LABELS, role);

export const holderRoles = (holder: UnitRoleHolder): string =>
  [...new Set(holder.roles.map(({ role }) => (isRole(role) ? ROLE_LABELS[role] : role)))].join(
    ', ',
  );
