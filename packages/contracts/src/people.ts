import { z } from 'zod';
import { Role, ROLES } from './access.js';
import { NO_INVISIBLE_CHARACTERS } from './groups.js';
import { PersonInvite } from './invites.js';

export const PERSON_STATUSES = ['invited', 'active', 'deactivated'] as const;
export const PersonStatus = z.enum(PERSON_STATUSES);
export type PersonStatus = z.infer<typeof PersonStatus>;

export const PEOPLE_LIMITS = {
  displayName: 200,
  email: 254,
  search: 100,
  pageSize: 100,
  defaultPageSize: 50,
  cursor: 2048,
} as const;

// The database cannot store a NUL, and nobody means a line break in a name or a search.
const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(NO_CONTROL_CHARACTERS, 'Control characters are not allowed');

const DisplayName = text(PEOPLE_LIMITS.displayName);
const Email = z.string().trim().toLowerCase().max(PEOPLE_LIMITS.email).pipe(z.email());
// Any id Postgres can hold, in lower case so the same person is the same id however it was typed.
const PersonId = z.guid().toLowerCase();

export const PersonParams = z.object({ id: PersonId });
export type PersonParams = z.infer<typeof PersonParams>;

export const PersonRoleParams = z.object({ id: PersonId, role: Role });
export type PersonRoleParams = z.infer<typeof PersonRoleParams>;

export const NewPersonBody = z.strictObject({ email: Email, displayName: DisplayName });
export type NewPersonBody = z.infer<typeof NewPersonBody>;

export const PersonChangesBody = z
  .strictObject({ email: Email.optional(), displayName: DisplayName.optional() })
  .refine((changes) => changes.email !== undefined || changes.displayName !== undefined, {
    message: 'Give a display name or an email to change',
  });
export type PersonChangesBody = z.infer<typeof PersonChangesBody>;

/** What a person may change about themselves. Strict, so an id, an email or a role is refused. */
export const MyNameBody = z.strictObject({
  displayName: DisplayName.regex(NO_INVISIBLE_CHARACTERS, 'Invisible characters are not allowed'),
});
export type MyNameBody = z.infer<typeof MyNameBody>;

export const MyName = z.object({
  displayName: z.string().nullable(),
  /** False when a directory gives the name: the next sync would undo a change made here. */
  canChange: z.boolean(),
});
export type MyName = z.infer<typeof MyName>;

/** In a people list's role filter: the people nobody gave a role, across the organisation or over a unit. */
export const NO_ROLE = 'none';
export const PEOPLE_ROLE_FILTERS = [...ROLES, NO_ROLE] as const;
export const PeopleRoleFilter = z.enum(PEOPLE_ROLE_FILTERS);
export type PeopleRoleFilter = z.infer<typeof PeopleRoleFilter>;

export const PeopleQuery = z.object({
  q: text(PEOPLE_LIMITS.search).optional(),
  status: PersonStatus.optional(),
  role: PeopleRoleFilter.optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PEOPLE_LIMITS.pageSize)
    .default(PEOPLE_LIMITS.defaultPageSize),
  cursor: z.string().min(1).max(PEOPLE_LIMITS.cursor).optional(),
});
export type PeopleQuery = z.infer<typeof PeopleQuery>;

export const PersonRole = z.object({ role: z.string(), sources: z.array(z.string()) });
export type PersonRole = z.infer<typeof PersonRole>;

export const Person = z.object({
  id: z.guid(),
  email: z.string(),
  displayName: z.string().nullable(),
  status: PersonStatus,
  hasSignedIn: z.boolean(),
  source: z.string(),
  roles: z.array(PersonRole),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deactivatedAt: z.iso.datetime().nullable(),
  /** Null for everyone who is not waiting on an invite link. */
  invite: PersonInvite.nullable(),
});
export type Person = z.infer<typeof Person>;

/**
 * How the sign-in server stands with someone just given a role that needs a one-time code.
 * `asked`: it asks them for one. The others name what is left to do by hand: `check_device`, their
 * account comes in through a school's sign-in, so their device is checked before anything is
 * turned on; `no_account`, there is no account yet; `unconfirmed`, the server did not say it was done.
 */
export const SIGN_IN_CODE_STATES = ['asked', 'check_device', 'no_account', 'unconfirmed'] as const;
export const SignInCode = z.object({
  state: z.enum(SIGN_IN_CODE_STATES),
  /** The sign-in server's own role that makes it ask, as whoever finishes by hand looks for it. */
  serverRole: z.string(),
});
export type SignInCode = z.infer<typeof SignInCode>;

/**
 * A person just given a role. `signInCode` is there only for a role that needs a code, on an
 * install that manages its sign-in accounts.
 */
export const PersonRoleGiven = Person.extend({ signInCode: SignInCode.optional() });
export type PersonRoleGiven = z.infer<typeof PersonRoleGiven>;

/** A role a person holds over one unit and everything below it, with every source that gave it. */
export const PersonUnitRole = z.object({
  orgUnitId: z.guid(),
  unitName: z.string(),
  role: z.string(),
  sources: z.array(z.string()),
});
export type PersonUnitRole = z.infer<typeof PersonUnitRole>;

export const PersonUnitRoleList = z.object({
  items: z.array(PersonUnitRole),
  /** The person holds more than the list shows. */
  more: z.boolean(),
});
export type PersonUnitRoleList = z.infer<typeof PersonUnitRoleList>;

/** The units a person is in that the caller may see, by name. `items` holds the first few. */
export const PersonTeams = z.object({
  items: z.array(z.object({ id: z.guid(), name: z.string() })),
  total: z.number().int().min(0),
});
export type PersonTeams = z.infer<typeof PersonTeams>;

export const PersonLearning = z.object({
  /** Published courses the person is enrolled in now. */
  given: z.number().int().min(0),
  /** How many of those they completed. */
  done: z.number().int().min(0),
  /**
   * When they last opened a course, made progress or confirmed they were done; up to an hour
   * behind. Null when they never have. Signing in does not count.
   */
  lastActiveAt: z.iso.datetime().nullable(),
});
export type PersonLearning = z.infer<typeof PersonLearning>;

/** A person as the list shows them. */
export const ListedPerson = Person.extend({
  teams: PersonTeams,
  /** Null when the caller may not see how this person is doing. */
  learning: PersonLearning.nullable(),
});
export type ListedPerson = z.infer<typeof ListedPerson>;

export const PeoplePage = z.object({
  items: z.array(ListedPerson),
  nextCursor: z.string().nullable(),
});
export type PeoplePage = z.infer<typeof PeoplePage>;
