import { z } from 'zod';
import { Role, UnitRole } from './access.js';

export const ORG_UNIT_KINDS = ['division', 'team'] as const;
export const OrgUnitKind = z.enum(ORG_UNIT_KINDS);
export type OrgUnitKind = z.infer<typeof OrgUnitKind>;

export const ORG_UNIT_NAME_MAX = 200;
/** How many levels the tree can have, from a unit at the top down to the deepest one. */
export const ORG_UNIT_LEVELS_MAX = 16;
export const ORG_UNIT_PAGE_DEFAULT = 25;
export const ORG_UNIT_PAGE_MAX = 100;

// Line breaks and other control characters would break a tree drawn one unit per line. The line
// and paragraph separators break a line too, and are not control characters to Unicode.
const CONTROL_CHARACTER = /[\p{Cc}\u2028\u2029]/u;

export const OrgUnitName = z
  .string()
  .trim()
  .min(1, 'Give the unit a name')
  .max(ORG_UNIT_NAME_MAX, `A name can be at most ${ORG_UNIT_NAME_MAX} characters`)
  .refine((name) => !CONTROL_CHARACTER.test(name), 'A name cannot hold line breaks or tabs');

const Id = z.guid();
const Limit = z.coerce.number().int().min(1).max(ORG_UNIT_PAGE_MAX).default(ORG_UNIT_PAGE_DEFAULT);
const Cursor = z.string().min(1).max(4096);
// Postgres refuses a NUL in text, so control characters are turned away here rather than there.
const Search = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((text) => !CONTROL_CHARACTER.test(text), 'Search text cannot hold control characters');

export const OrgUnitParams = z.object({ id: Id });
export const OrgUnitMemberParams = z.object({ id: Id, userId: Id });
/** Giving takes only a role that can be held over a unit. */
export const GiveUnitRoleParams = z.object({ id: Id, role: UnitRole, userId: Id });
/** Removing takes any known role, so a stray row can be cleaned up. */
export const RemoveUnitRoleParams = z.object({ id: Id, role: Role, userId: Id });

/** A unit above another one: enough to draw where it sits. */
export const OrgUnitStep = z.object({ id: Id, name: z.string() });
export type OrgUnitStep = z.infer<typeof OrgUnitStep>;

export const OrgUnit = z.object({
  id: Id,
  parentId: Id.nullable(),
  kind: OrgUnitKind,
  name: z.string(),
  /** `manual` when made by hand, otherwise the sync that keeps it. */
  source: z.string(),
  /** The units above it that the caller may see, from the top down. */
  path: z.array(OrgUnitStep),
  /** Units directly under it. */
  childCount: z.number().int(),
  /** People placed directly in it, not in the units below. */
  memberCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrgUnit = z.infer<typeof OrgUnit>;

export const OrgUnitList = z.object({ items: z.array(OrgUnit), nextCursor: z.string().nullable() });
export type OrgUnitList = z.infer<typeof OrgUnitList>;

/**
 * Without `q`: the units under `parentId`, or the top of what the caller may see. With `q`:
 * units whose name holds it, anywhere the caller may see, or inside `parentId` when given.
 */
export const ListOrgUnitsQuery = z.strictObject({
  parentId: Id.optional(),
  q: Search.optional(),
  cursor: Cursor.optional(),
  limit: Limit,
});
export type ListOrgUnitsQuery = z.infer<typeof ListOrgUnitsQuery>;

export const CreateOrgUnitBody = z.strictObject({
  name: OrgUnitName,
  kind: OrgUnitKind,
  /** Left out or null: at the top. */
  parentId: Id.nullish(),
});
export type CreateOrgUnitBody = z.infer<typeof CreateOrgUnitBody>;

/** Any of the three; `parentId` moves the unit, and null moves it to the top. */
export const UpdateOrgUnitBody = z
  .strictObject({
    name: OrgUnitName.optional(),
    kind: OrgUnitKind.optional(),
    parentId: Id.nullable().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Send at least one of name, kind or parentId',
  });
export type UpdateOrgUnitBody = z.infer<typeof UpdateOrgUnitBody>;

const PersonSummary = {
  id: Id,
  displayName: z.string().nullable(),
  email: z.string(),
  status: z.enum(['invited', 'active', 'deactivated']),
};

export const OrgUnitMembership = z.object({
  orgUnitId: Id,
  /** `manual` when placed by hand, otherwise the sync that placed them. */
  source: z.string(),
  addedAt: z.string(),
});
export type OrgUnitMembership = z.infer<typeof OrgUnitMembership>;

/** A person once, with each place they hold in the unit asked about (and below it, if asked). */
export const OrgUnitMember = z.object({
  ...PersonSummary,
  memberships: z.array(OrgUnitMembership),
});
export type OrgUnitMember = z.infer<typeof OrgUnitMember>;

export const OrgUnitMemberList = z.object({
  items: z.array(OrgUnitMember),
  nextCursor: z.string().nullable(),
});
export type OrgUnitMemberList = z.infer<typeof OrgUnitMemberList>;

export const ListOrgUnitMembersQuery = z.strictObject({
  /** `true` also lists the people of every unit below. */
  descendants: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  q: Search.optional(),
  cursor: Cursor.optional(),
  limit: Limit,
});
export type ListOrgUnitMembersQuery = z.infer<typeof ListOrgUnitMembersQuery>;

/** After a place given by hand is removed: what else still puts the person in the unit. */
export const OrgUnitMemberRemoved = z.object({ remainingSources: z.array(z.string()) });
export type OrgUnitMemberRemoved = z.infer<typeof OrgUnitMemberRemoved>;

export const UnitRoleGrant = z.object({
  role: z.string(),
  /** `manual` when given by hand, otherwise what gave it (a sign-in group, a sync). */
  source: z.string(),
  givenAt: z.string(),
});
export type UnitRoleGrant = z.infer<typeof UnitRoleGrant>;

/** A person once, with each role they hold over the unit asked about. */
export const UnitRoleHolder = z.object({ ...PersonSummary, roles: z.array(UnitRoleGrant) });
export type UnitRoleHolder = z.infer<typeof UnitRoleHolder>;

export const UnitRoleHolderList = z.object({
  items: z.array(UnitRoleHolder),
  nextCursor: z.string().nullable(),
});
export type UnitRoleHolderList = z.infer<typeof UnitRoleHolderList>;

export const ListUnitRoleHoldersQuery = z.strictObject({ cursor: Cursor.optional(), limit: Limit });
export type ListUnitRoleHoldersQuery = z.infer<typeof ListUnitRoleHoldersQuery>;

/** After a role given by hand is removed: what else still gives the person that role there. */
export const UnitRoleRemoved = z.object({ remainingSources: z.array(z.string()) });
export type UnitRoleRemoved = z.infer<typeof UnitRoleRemoved>;
