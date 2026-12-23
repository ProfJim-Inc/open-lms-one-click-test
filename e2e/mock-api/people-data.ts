// The people the mock organisation starts with. Every test gets its own copy (see people.ts).
import type { MailOutcome, Person, PersonRole, PersonStatus } from '@open-lms/contracts';
import { BY_HAND } from './people-rules.ts';
import { PEOPLE, type PersonKey } from './personas.ts';

const ADDED = '2026-09-14T09:00:00.000Z';
const FIRST_SETUP = 'bootstrap';

interface Seed {
  id: string;
  email: string;
  displayName: string | null;
  status?: PersonStatus;
  roles?: PersonRole[];
}

const held = (role: string, ...sources: string[]): PersonRole => ({
  role,
  sources: sources.length > 0 ? sources : [BY_HAND],
});

function person(seed: Seed): Person {
  const status = seed.status ?? 'active';
  return {
    id: seed.id,
    email: seed.email,
    displayName: seed.displayName,
    status,
    hasSignedIn: status !== 'invited',
    source: BY_HAND,
    roles: seed.roles ?? [],
    createdAt: ADDED,
    updatedAt: ADDED,
    deactivatedAt: status === 'deactivated' ? ADDED : null,
    invite: null,
  };
}

function signedIn(key: PersonKey, roles: PersonRole[]): Person {
  const { id, email, displayName } = PEOPLE[key];
  return person({ id, email, displayName, roles });
}

/** People the journeys open by id. */
export const FIXTURES = {
  invited: '11111111-1111-4111-8111-111111111101',
  deactivated: '11111111-1111-4111-8111-111111111102',
  twoSources: '11111111-1111-4111-8111-111111111103',
  noName: '11111111-1111-4111-8111-111111111104',
  longName: '11111111-1111-4111-8111-111111111105',
  plain: '11111111-1111-4111-8111-111111111106',
} as const;

const LONG_NAME = `${'Wolfeschlegelsteinhausenbergerdorff'.repeat(4)} ${'Hubert'.repeat(8)}`;
const LONG_EMAIL = `${'a.very.long.mailbox.name.'.repeat(6)}end@${'department.'.repeat(5)}example.org`;

const NAMED: Person[] = [
  // The only active IT admin, with the role given by hand.
  signedIn('it-admin', [held('author'), held('it_admin')]),
  signedIn('admin', [held('admin'), held('author')]),
  signedIn('manager', [held('manager')]),
  signedIn('auditor', [held('auditor')]),
  signedIn('learner', []),
  signedIn('newer-api', [held('librarian'), held('manager')]),
  person({
    id: FIXTURES.invited,
    email: 'ben.carter@example.org',
    displayName: 'Ben Carter',
    status: 'invited',
  }),
  // Set the organisation up, then left: the role came with the first setup.
  person({
    id: FIXTURES.deactivated,
    email: 'elena.petrova@example.org',
    displayName: 'Elena Petrova',
    status: 'deactivated',
    roles: [held('it_admin', FIRST_SETUP)],
  }),
  person({
    id: FIXTURES.twoSources,
    email: 'farid.haddad@example.org',
    displayName: 'Farid Haddad',
    roles: [held('author', 'manual', 'scim')],
  }),
  person({
    id: FIXTURES.noName,
    email: 'h.lindqvist@example.org',
    displayName: null,
    status: 'invited',
  }),
  person({ id: FIXTURES.longName, email: LONG_EMAIL, displayName: LONG_NAME }),
  person({ id: FIXTURES.plain, email: 'grace.mbeki@example.org', displayName: 'Grace Mbeki' }),
];

const FIRST = [
  'Aiko',
  'Bruno',
  'Chidi',
  'Dalia',
  'Emil',
  'Fatima',
  'Goran',
  'Hana',
  'Ivo',
  'Jamila',
  'Kofi',
  'Lena',
  'Mateo',
];
const LAST = [
  'Tanaka',
  'Silva',
  'Eze',
  'Haddad',
  'Novak',
  'Khan',
  'Petrov',
  'Sato',
  'Marek',
  'Osei',
];

const pick = <T>(index: number, every: number, value: T): T[] =>
  index % every === 0 ? [value] : [];

const generatedId = (index: number): string =>
  `22222222-2222-4222-8222-${String(index).padStart(12, '0')}`;

function generated(index: number): Person {
  const first = FIRST[index % FIRST.length] ?? 'Sam';
  const last = LAST[Math.floor(index / FIRST.length) % LAST.length] ?? 'Lee';
  const [status = 'active'] = [
    ...pick<PersonStatus>(index, 7, 'invited'),
    ...pick<PersonStatus>(index, 11, 'deactivated'),
  ];
  return person({
    id: generatedId(index),
    email: `${first}.${last}@example.org`.toLowerCase(),
    displayName: `${first} ${last}`,
    status,
    roles: [...pick(index, 13, held('author')), ...pick(index, 9, held('manager'))],
  });
}

const GENERATED_COUNT = FIRST.length * LAST.length;

/** Invited people who hold an invite, one for each state the list has to draw. */
export const INVITE_FIXTURES = {
  sent: generatedId(7),
  mailFailed: generatedId(14),
  linkOnly: generatedId(21),
  expired: generatedId(28),
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const INVITE_DAYS = 7;
// Each: who holds it, how its mail went, and how many days ago its link was made.
const INVITES_HELD: [id: string, mail: MailOutcome, daysAgo: number][] = [
  [INVITE_FIXTURES.sent, 'sent', 1],
  [INVITE_FIXTURES.mailFailed, 'failed', 1],
  [INVITE_FIXTURES.linkOnly, 'not_configured', 1],
  [INVITE_FIXTURES.expired, 'sent', INVITE_DAYS + 1],
];

// Counted back from the moment a test starts, so "expired" and "can be sent again" stay true.
function withInvites(people: Person[], now: number): Person[] {
  for (const [id, mail, daysAgo] of INVITES_HELD) {
    const holder = people.find((person) => person.id === id);
    const sentAt = now - daysAgo * DAY_MS;
    Object.assign(holder ?? {}, {
      invite: {
        sentAt: new Date(sentAt).toISOString(),
        expiresAt: new Date(sentAt + INVITE_DAYS * DAY_MS).toISOString(),
        sendCount: 1,
        mail,
      },
    });
  }
  return people;
}

/** A fresh copy of the organisation: the named people and enough others for three pages. */
export function seedPeople(now = Date.now()): Person[] {
  const others = Array.from({ length: GENERATED_COUNT }, (_unused, index) => generated(index + 1));
  return withInvites(structuredClone([...NAMED, ...others]), now);
}
