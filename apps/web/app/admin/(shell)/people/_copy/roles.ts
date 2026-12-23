import {
  needsCode,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  type Permission,
  type Role,
} from '@open-lms/contracts';
import { ROLE_LABELS } from '../../../_menu/access';

// One phrase per permission. A permission added to the contract fails type-check here.
export const ALLOWS: Readonly<Record<Permission, string>> = {
  'people.read': 'see people',
  'people.manage': 'add and change people',
  'org.manage': 'change the organisation tree',
  'roles.manage': 'give and remove roles',
  'courses.manage': 'manage courses',
  'enrolments.manage': 'enrol people',
  'progress.read': 'see progress',
  'context.manage': 'choose connectors, and what each item may know about learners',
  'audit.read': 'read the audit log',
  'platform.manage': 'change platform settings',
};
// Up to this many missing permissions, "everything except" reads shorter than the full list.
const FEW = 2;

const READS_ONLY: Role = 'auditor';
/** From the role that adds least to the one that adds most. The auditor stands last, as designed. */
export const ROLES_IN_ORDER: readonly Role[] = [
  ...ROLES.filter((role) => role !== READS_ONLY).reverse(),
  READS_ONLY,
];

/** What a person with no stored role is: everyone can learn without one. */
export const LEARNER = 'Learner';
export const LEARNER_ALLOWS = 'Takes courses. No access to the admin area.';

/** The role source an admin's own change has; the only kind the API removes. */
export const BY_HAND = 'manual';
const SOURCES: Readonly<Record<string, string>> = {
  [BY_HAND]: 'an admin',
  bootstrap: 'the first setup',
  scim: 'your directory sync',
};
// The rest of the source is the id of the rule that ties the group to the role.
const SIGN_IN_GROUP = 'idp-group:';

function sentence(parts: readonly string[]): string {
  const last = parts.at(-1) ?? '';
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${last}` : last;
}

const phrases = (permissions: readonly Permission[]): string[] =>
  PERMISSIONS.filter((permission) => permissions.includes(permission)).map(
    (permission) => ALLOWS[permission],
  );

/** One plain line for a set of permissions, worked out from the contract's own list. */
export function describeAllowed(held: readonly Permission[]): string {
  const missing = PERMISSIONS.filter((permission) => !held.includes(permission));
  if (missing.length === 0) {
    return 'Can do everything in the admin area.';
  }
  if (held.length === 0) {
    return 'Adds nothing to what every person can do.';
  }
  return missing.length <= FEW
    ? `Can do everything except ${sentence(phrases(missing))}.`
    : `Can ${sentence(phrases(held))}.`;
}

const known = (name: string): Role | undefined => ROLES.find((role) => role === name);

/** What a role allows. The API may name a role this build has never heard of. */
export function describeRole(name: string): string {
  const role = known(name);
  return role
    ? describeAllowed(ROLE_PERMISSIONS[role])
    : 'This version of the admin area does not know this role.';
}

/** A person nobody gave a role: every person can learn without one. */
export const LEARNER_LABEL = 'Learner';

const CODE_NOTE =
  'They may need a one-time code to use it. If sign-in never asks for one, whoever runs sign-in can turn it on.';

/** What the dialog that gives a role says: what it allows, and what the person has to do for it. */
export const giveRoleMessage = (role: Role): string =>
  needsCode(role) ? `${describeRole(role)} ${CODE_NOTE}` : describeRole(role);

/** The people who hold a role, for a filter: "Admins". */
export const roleGroupLabel = (role: Role): string => `${ROLE_LABELS[role]}s`;

export function roleLabel(name: string): string {
  const role = known(name);
  return role ? ROLE_LABELS[role] : name;
}

export function sourceLabel(source: string): string {
  if (source.startsWith(SIGN_IN_GROUP)) {
    return 'a sign-in group';
  }
  return Object.hasOwn(SOURCES, source) ? (SOURCES[source] ?? source) : 'another source';
}

/** What to say under a role that an admin's change alone does not decide; null when it does. */
export function sourcesNote(sources: readonly string[]): string | null {
  const labels = sources.filter((source) => source !== BY_HAND).map(sourceLabel);
  const others = [...new Set(labels)];
  if (others.length === 0) {
    return null;
  }
  return sources.includes(BY_HAND)
    ? `Also given by ${sentence(others)}. Removing it here will not take it away.`
    : `Given by ${sentence(others)}. It cannot be removed here.`;
}
