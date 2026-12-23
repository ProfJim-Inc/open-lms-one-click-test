import { z } from 'zod';

export const GROUP_LIMITS = {
  name: 200,
  description: 2000,
  search: 100,
  pageSize: 100,
  defaultPageSize: 25,
  cursor: 4096,
  /** People added or removed in one request. */
  batch: 500,
} as const;

// The database cannot store a NUL, and nobody means a line break in a name or a search.
const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;
const NO_CONTROL_CHARACTERS_BUT_LINES = /^(?:[^\p{Cc}]|[\t\n\r])*$/u;
// Characters nobody sees: two names that look the same must be the same. The joiners U+200C and
// U+200D stay, because Persian words and joined emoji are written with them.
export const NO_INVISIBLE_CHARACTERS =
  /^[^\u00AD\u061C\u200B\u200E\u200F\u2060\u202A-\u202E\u2066-\u2069]*$/u;
const CONTROL_MESSAGE = 'Control characters are not allowed';

// A name is told apart by eye in a picker, so it is stored one way: composed letters, single
// spaces, none at the ends. Only white space is then nothing, and refused.
const GroupName = z
  .string()
  .transform((name) => name.normalize('NFC').replace(/\s+/gu, ' ').trim())
  .pipe(
    z
      .string()
      .min(1, 'Give the group a name')
      .max(GROUP_LIMITS.name)
      .regex(NO_CONTROL_CHARACTERS, CONTROL_MESSAGE)
      .regex(NO_INVISIBLE_CHARACTERS, 'Invisible characters are not allowed'),
  );

// Line breaks are kept. Nothing, or only white space, means no description.
const GroupDescription = z
  .string()
  .transform((description) => description.normalize('NFC').trim())
  .pipe(
    z
      .string()
      .max(GROUP_LIMITS.description)
      .regex(NO_CONTROL_CHARACTERS_BUT_LINES, CONTROL_MESSAGE),
  )
  .transform((description) => (description === '' ? null : description))
  .nullable();

// Any id Postgres can hold, in lower case so the same row is the same id however it was typed.
const Id = z.guid().toLowerCase();

const IdParams = z.object({ id: Id });

export const GroupParams = IdParams;
export type GroupParams = z.infer<typeof GroupParams>;

/** For the groups one person is in: the id is the person's. */
export const GroupsOfPersonParams = IdParams;
export type GroupsOfPersonParams = z.infer<typeof GroupsOfPersonParams>;

export const NewGroupBody = z.strictObject({
  name: GroupName,
  description: GroupDescription.optional(),
});
export type NewGroupBody = z.infer<typeof NewGroupBody>;

export const GroupChangesBody = z
  .strictObject({ name: GroupName.optional(), description: GroupDescription.optional() })
  .refine((changes) => changes.name !== undefined || changes.description !== undefined, {
    message: 'Give a name or a description to change',
  });
export type GroupChangesBody = z.infer<typeof GroupChangesBody>;

const page = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(GROUP_LIMITS.pageSize)
    .default(GROUP_LIMITS.defaultPageSize),
  cursor: z.string().min(1).max(GROUP_LIMITS.cursor).optional(),
};

const search = z
  .string()
  .trim()
  .min(1)
  .max(GROUP_LIMITS.search)
  .regex(NO_CONTROL_CHARACTERS, CONTROL_MESSAGE)
  .optional();

/** `q` finds a few letters anywhere in the name. */
export const GroupsQuery = z.object({ q: search, ...page });
export type GroupsQuery = z.infer<typeof GroupsQuery>;

/** `q` finds a few letters anywhere in a member's name or email. */
export const GroupMembersQuery = z.object({ q: search, ...page });
export type GroupMembersQuery = z.infer<typeof GroupMembersQuery>;

export const GroupsOfPersonQuery = z.object(page);
export type GroupsOfPersonQuery = z.infer<typeof GroupsOfPersonQuery>;

/** The people to add or remove. An id given twice counts once. */
export const GroupMemberIdsBody = z.strictObject({
  personIds: z
    .array(Id)
    .min(1)
    .max(GROUP_LIMITS.batch)
    .transform((ids) => [...new Set(ids)]),
});
export type GroupMemberIdsBody = z.infer<typeof GroupMemberIdsBody>;

export const Group = z.object({
  id: z.guid(),
  name: z.string(),
  description: z.string().nullable(),
  /** `manual`, or the sync or rule that owns the group; only a `manual` group is edited by hand. */
  source: z.string(),
  /** Each person once, deactivated people included: the number of rows the member list has. */
  memberCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Group = z.infer<typeof Group>;

export const GroupsPage = z.object({ items: z.array(Group), nextCursor: z.string().nullable() });
export type GroupsPage = z.infer<typeof GroupsPage>;

export const GroupMember = z.object({
  id: z.guid(),
  email: z.string(),
  displayName: z.string().nullable(),
  status: z.enum(['invited', 'active', 'deactivated']),
  /** Who holds the person in the group. Removing by hand ends only `manual`. */
  sources: z.array(z.string()),
  addedAt: z.iso.datetime(),
});
export type GroupMember = z.infer<typeof GroupMember>;

export const GroupMembersPage = z.object({
  items: z.array(GroupMember),
  nextCursor: z.string().nullable(),
});
export type GroupMembersPage = z.infer<typeof GroupMembersPage>;

/** Every id asked for is in exactly one of the three lists. */
export const GroupMembersAdded = z.object({
  added: z.array(z.guid()),
  /** Already added by hand; nothing changed. */
  alreadyMembers: z.array(z.guid()),
  /** `not_found`: nobody in the organisation has this id. `deactivated`: the person is. */
  notAdded: z.array(z.object({ personId: z.guid(), reason: z.enum(['not_found', 'deactivated']) })),
});
export type GroupMembersAdded = z.infer<typeof GroupMembersAdded>;

/** Every id asked for is in exactly one of the three lists. */
export const GroupMembersRemoved = z.object({
  removed: z.array(z.guid()),
  /** Still in the group through a rule or a sync, named in `sources`; remove them there. */
  stillMembers: z.array(z.object({ personId: z.guid(), sources: z.array(z.string()) })),
  /** Were not in the group, so nothing changed. */
  notMembers: z.array(z.guid()),
});
export type GroupMembersRemoved = z.infer<typeof GroupMembersRemoved>;

export const GroupOfPerson = z.object({
  id: z.guid(),
  name: z.string(),
  /** Who holds the person in this group. */
  sources: z.array(z.string()),
  addedAt: z.iso.datetime(),
});
export type GroupOfPerson = z.infer<typeof GroupOfPerson>;

export const GroupsOfPersonPage = z.object({
  items: z.array(GroupOfPerson),
  nextCursor: z.string().nullable(),
});
export type GroupsOfPersonPage = z.infer<typeof GroupsOfPersonPage>;
