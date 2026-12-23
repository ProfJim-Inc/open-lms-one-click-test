// The records in the mock audit log, newest first. Times count back from now, so "Today" and
// "Last 7 days" always have something in them.
import type { AuditEvent, AuditParty } from '@open-lms/contracts';
import { UNITS } from './org-tree-data.ts';
import { PEOPLE, type PersonKey } from './personas.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FILLER = 70;

export const PARTIES = {
  removed: '55555555-5555-4555-8555-000000000001',
  deleted: '55555555-5555-4555-8555-000000000002',
  deactivated: '11111111-1111-4111-8111-111111111102',
  group: '55555555-5555-4555-8555-000000000003',
  token: '55555555-5555-4555-8555-000000000004',
  oldToken: '55555555-5555-4555-8555-000000000005',
  mapping: '55555555-5555-4555-8555-000000000006',
  coach: '55555555-5555-4555-8555-000000000007',
} as const;

const signedIn = (key: PersonKey): AuditParty => ({
  type: 'person',
  id: PEOPLE[key].id,
  name: PEOPLE[key].displayName ?? PEOPLE[key].email,
  status: 'active',
});
const party = (
  type: string,
  id: string,
  name: string | null,
  status: AuditParty['status'],
): AuditParty => ({ type, id, name, status });

const ASHA = signedIn('it-admin');
const MARIA = signedIn('admin');
const DANIEL = signedIn('manager');
const DIRECTORY = party('scim_token', PARTIES.token, 'Head office directory', 'active');
const OLD_DIRECTORY = party('scim_token', PARTIES.oldToken, 'Trial directory', 'revoked');
const REMOVED = party('person', PARTIES.removed, 'Ines Moreau', 'removed');
const DEACTIVATED = party('person', PARTIES.deactivated, 'Kenji Sato', 'deactivated');
const DELETED = party('person', PARTIES.deleted, null, 'deleted');
const GROUP = party('group', PARTIES.group, 'Warehouse team', 'active');

interface Seed {
  ago: number;
  action: string;
  actor: AuditParty | null;
  subject: AuditParty;
  details?: AuditEvent['details'];
}

const NOTABLE: Seed[] = [
  {
    ago: 12 * MINUTE,
    action: 'role.given',
    actor: MARIA,
    subject: DANIEL,
    details: { role: 'manager' },
  },
  { ago: 20 * MINUTE, action: 'person.removed', actor: DIRECTORY, subject: REMOVED },
  { ago: 31 * MINUTE, action: 'group.members_added', actor: DIRECTORY, subject: GROUP },
  {
    ago: 2 * HOUR,
    action: 'person.updated',
    actor: MARIA,
    subject: DANIEL,
    details: { changed: ['displayName', 'email'] },
  },
  { ago: 3 * HOUR, action: 'person.deactivated', actor: ASHA, subject: DEACTIVATED },
  { ago: DAY, action: 'scim_token.revoked', actor: ASHA, subject: OLD_DIRECTORY },
  {
    ago: 2 * DAY,
    action: 'role.removed',
    actor: ASHA,
    subject: MARIA,
    details: { role: 'author' },
  },
  { ago: 3 * DAY, action: 'person.created', actor: OLD_DIRECTORY, subject: DELETED },
  // From an API newer than this web build.
  {
    ago: 4 * DAY,
    action: 'certificate.issued',
    actor: ASHA,
    subject: party('certificate', PARTIES.deleted, null, 'unknown'),
  },
  {
    ago: 5 * DAY,
    action: 'group_role_mapping.created',
    actor: ASHA,
    subject: party('group_role_mapping', PARTIES.mapping, '/Staff/Editors', 'active'),
    details: { groupPath: '/Staff/Editors', role: 'author', orgUnitId: 'organisation' },
  },
  {
    ago: 6 * DAY,
    action: 'unit.role_given',
    actor: ASHA,
    subject: DANIEL,
    details: { role: 'manager', unitId: UNITS.sales },
  },
  {
    ago: 7 * DAY,
    action: 'unit.member_added',
    actor: ASHA,
    subject: DANIEL,
    details: { unitId: PARTIES.deleted },
  },
  {
    ago: 8 * DAY,
    action: 'unit.updated',
    actor: ASHA,
    subject: party('unit', UNITS.midMarket, 'Mid-market', 'active'),
    details: { changed: ['name', 'parentId'] },
  },
  {
    ago: 9 * DAY,
    action: 'context_policy.updated',
    actor: MARIA,
    subject: party('course', PARTIES.coach, 'Discovery call coach', 'active'),
    details: { allowedFields: ['role', 'team', 'skills'], previousAllowedFields: ['role'] },
  },
  {
    ago: 40 * DAY,
    action: 'role.given',
    actor: null,
    subject: ASHA,
    details: { role: 'it_admin' },
  },
];

// Enough older records for a second page.
const older: Seed[] = Array.from({ length: FILLER }, (_, index) => ({
  ago: 50 * DAY + index * HOUR,
  action: 'group.updated',
  actor: DIRECTORY,
  subject: GROUP,
}));

const idOf = (index: number): string =>
  `44444444-4444-4444-8444-${String(index + 1).padStart(12, '0')}`;

export function seedEvents(now: number): AuditEvent[] {
  return [...NOTABLE, ...older].map(({ ago, details = {}, ...event }, index) => ({
    id: idOf(index),
    at: new Date(now - ago).toISOString(),
    ...event,
    details,
    requestId: null,
  }));
}
