import { type users } from '../schema.js';
import { addDays, daysBefore, pick, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';

type NewPerson = typeof users.$inferInsert;

// Invented on purpose: short first names and plant or land words, at a domain kept for tests,
// which never resolves, so no mail to these people can leave the install.
const FIRST = [
  ...['Ada', 'Bram', 'Cleo', 'Dara', 'Eli', 'Fenn', 'Gus', 'Hana', 'Ivo', 'Juno'],
  ...['Kit', 'Lena', 'Milo', 'Nia', 'Otis', 'Pia', 'Quin', 'Rae', 'Sol', 'Tess'],
];
const LAST = [
  ...['Alder', 'Birch', 'Cedar', 'Dune', 'Ember', 'Flint', 'Grove', 'Heath', 'Ivy', 'Juniper'],
  ...['Kestrel', 'Larch', 'Moss', 'Nettle', 'Oak', 'Pine', 'Quill', 'Reed', 'Sorrel', 'Thorn'],
  'Willow',
];
const EMAIL_DOMAIN = 'example.test';

/**
 * The first people are left as they are before a first sign-in: invited, with no sign-in id. A
 * sign-in whose verified email is one of theirs is linked to them, so these are the people a
 * developer can sign in as, one for each kind of access.
 */
export const DOOR_PEOPLE = [
  'IT admin',
  'Admin',
  'Author',
  'Manager',
  'Manager of the Customer Care team only',
  'No role',
] as const;
export const DOORS = DOOR_PEOPLE.length;

/**
 * `door` and `invited` never signed in. `synced` was added by a sync with a sign-in id but has not
 * visited. `left` was deactivated after signing in, `left-unseen` before ever signing in.
 */
export type Standing = 'door' | 'active' | 'invited' | 'synced' | 'left' | 'left-unseen';

export function standingOf(index: number): Standing {
  if (index < DOORS) {
    return 'door';
  }
  if (index % 12 === 11) {
    return index % 24 === 23 ? 'left-unseen' : 'left';
  }
  if (index % 7 === 6) {
    return 'invited';
  }
  return index % 20 === 10 ? 'synced' : 'active';
}

const STATUS: Record<Standing, NonNullable<NewPerson['status']>> = {
  door: 'invited',
  invited: 'invited',
  synced: 'invited',
  active: 'active',
  left: 'deactivated',
  'left-unseen': 'deactivated',
};
const HAS_SIGN_IN_ID: readonly Standing[] = ['active', 'synced', 'left'];

/** Added by an HR import rather than by hand: it carries the import's own id for the person. */
export const isImported = (index: number): boolean =>
  standingOf(index) === 'synced' || index % 9 === 8;

/** Put in by the company directory over SCIM, which keeps the person's directory id and name. */
export const isProvisioned = (index: number): boolean =>
  index >= DOORS && index % 16 === 6 && !isImported(index);

function sourceOf(index: number, displayName: string | null) {
  if (isProvisioned(index)) {
    const [givenName, familyName] = (displayName ?? '').split(' ');
    return {
      source: 'scim',
      sourceId: `dir-${2000 + index}`,
      scimUserName: emailOf(index),
      scimName: displayName ? { givenName, familyName, formatted: displayName } : null,
    };
  }
  const imported = isImported(index);
  return {
    source: imported ? 'import' : 'manual',
    sourceId: imported ? `hr-${1000 + index}` : null,
  };
}

// 20 first names and 21 surnames share no factor, so the pair repeats only every 420 people.
const NAMES = FIRST.length * LAST.length;

export function nameOf(index: number): { displayName: string; email: string } {
  const first = FIRST[index % FIRST.length];
  const last = LAST[index % LAST.length];
  const round = Math.floor(index / NAMES);
  const again = round > 0 ? String(round + 1) : '';
  return {
    displayName: again ? `${first} ${last} ${again}` : `${first} ${last}`,
    email: `${first}.${last}${again}@${EMAIL_DOMAIN}`.toLowerCase(),
  };
}

export const emailOf = (index: number): string => nameOf(index).email;

/** How long ago the person was added: between one and six months. */
export const addedDaysAgo = (index: number): number => 30 + pick(index, 1, 150);

export const hasLeft = (index: number): boolean => STATUS[standingOf(index)] === 'deactivated';

/** Only someone who has signed in can have finished anything. */
export const hasSignedIn = (index: number): boolean =>
  standingOf(index) === 'active' || standingOf(index) === 'left';

/** Nobody leaves in their first ten days, which leaves room for what they did before leaving. */
export const DAYS_BEFORE_ANYONE_LEAVES = 10;

/** How many days ago something happened in a person's first days: after they were added, before anyone leaves. */
export const inFirstDays = (index: number, slot: number, purpose: number): number =>
  addedDaysAgo(index) - 1 - pick(slot, purpose, 4);

function datesOf(index: number, standing: Standing, today: Date) {
  const createdAt = daysBefore(today, addedDaysAgo(index), 8 * 60 + pick(index, 2, 540));
  const gone = STATUS[standing] === 'deactivated';
  const deactivatedAt = gone
    ? addDays(createdAt, DAYS_BEFORE_ANYONE_LEAVES + pick(index, 3, 15))
    : null;
  const touched = standing === 'active' ? addDays(createdAt, pick(index, 4, 10)) : createdAt;
  return { createdAt, deactivatedAt, updatedAt: deactivatedAt ?? touched };
}

export function personAt(index: number, { today }: SampleOptions): NewPerson {
  const standing = standingOf(index);
  const { email } = nameOf(index);
  // Someone added by email alone has no name until they sign in.
  const displayName = index % 25 === 13 ? null : nameOf(index).displayName;
  return {
    id: sampleId('person', index),
    organisationId: SAMPLE_ORGANISATION_ID,
    externalId: HAS_SIGN_IN_ID.includes(standing) ? `sample-subject-${index}` : null,
    email,
    displayName,
    status: STATUS[standing],
    ...sourceOf(index, displayName),
    ...datesOf(index, standing, today),
  };
}

export function* people(options: SampleOptions): Generator<NewPerson> {
  for (let index = 0; index < options.people; index += 1) {
    yield personAt(index, options);
  }
}
