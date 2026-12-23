import { z } from 'zod';
import { Role } from './access.js';
import { type ErrorCode } from './api.js';

export const INVITE_LIMITS = {
  /** Addresses one request may hold, counted before duplicates are dropped. */
  emails: 100,
  /** One entry of the list as it was typed. A longer one is refused whole, not marked invalid. */
  entry: 1000,
  /** A link works for this many days after it is made. */
  expiryDays: 7,
  /** The shortest wait between two sends to the same person. */
  resendSeconds: 60,
  token: 200,
  /** A first password chosen through a link. The sign-in server's own rules come on top. */
  passwordMin: 8,
  passwordMax: 128,
} as const;

/** `already_member`: someone with this address exists, whatever their status. Nothing changed. */
export const INVITE_OUTCOMES = ['invited', 'already_member', 'invalid'] as const;
export const InviteOutcome = z.enum(INVITE_OUTCOMES);
export type InviteOutcome = z.infer<typeof InviteOutcome>;

/** `not_configured`: the install has no mail settings, which is a supported way to run it. */
export const MAIL_OUTCOMES = ['sent', 'not_configured', 'failed'] as const;
export const MailOutcome = z.enum(MAIL_OUTCOMES);
export type MailOutcome = z.infer<typeof MailOutcome>;

/** Where the person lands after sign-in: the admin portal when a role of theirs opens it. */
export const INVITE_LANDINGS = ['/admin', '/'] as const;
export const InviteLanding = z.enum(INVITE_LANDINGS);
export type InviteLanding = z.infer<typeof InviteLanding>;

/**
 * Addresses are taken as typed, so one bad line does not refuse the others: each is trimmed and
 * checked the way a new person's email is, and gets its own outcome. No `role` means a learner.
 */
export const InvitesBody = z.strictObject({
  emails: z.array(z.string().max(INVITE_LIMITS.entry)).min(1).max(INVITE_LIMITS.emails),
  role: Role.optional(),
  unitId: z.guid().toLowerCase().optional(),
});
export type InvitesBody = z.infer<typeof InvitesBody>;

/**
 * One per different address, in the order given. `email` is the address as stored, or as typed
 * when it is `invalid`. `mail` is there for `invited` only, and `link` only when the mail did not
 * go out, so an admin can pass it on by hand. `deactivated` is there, and true, only for an
 * `already_member` who is deactivated, and two more come with it. `hasSignedIn`: reactivating
 * gives back the access of someone who signed in before, with no invite; someone who never did
 * returns to waiting and can then be invited. `canReactivate`: whether the one who asked may
 * change this person at all; the route that reactivates still decides.
 */
export const InviteResult = z.object({
  email: z.string(),
  outcome: InviteOutcome,
  personId: z.guid().optional(),
  mail: MailOutcome.optional(),
  link: z.string().optional(),
  deactivated: z.boolean().optional(),
  hasSignedIn: z.boolean().optional(),
  canReactivate: z.boolean().optional(),
});
export type InviteResult = z.infer<typeof InviteResult>;

/**
 * Whether this install makes the sign-in account of everyone it invites, so they choose their
 * own password through their link. A fact about the install, never about one person or account.
 * Left out means it makes none, and someone has to see that the person can sign in.
 */
const MakesAccounts = z.boolean().optional();

export const InvitesResponse = z.object({
  results: z.array(InviteResult),
  makesAccounts: MakesAccounts,
});
export type InvitesResponse = z.infer<typeof InvitesResponse>;

/** The link an invited person holds now. Null on a person for everyone who holds none. */
export const PersonInvite = z.object({
  /** When the link they hold now was made, and mailed if mail is set up. */
  sentAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  sendCount: z.number().int().min(1),
  /** How the last mail went. */
  mail: MailOutcome,
});
export type PersonInvite = z.infer<typeof PersonInvite>;

/** A new link was made and the one before it stopped working. */
export const InviteResendResponse = z.object({
  mail: MailOutcome,
  link: z.string().optional(),
  sentAt: z.iso.datetime(),
  nextResendAt: z.iso.datetime(),
  makesAccounts: MakesAccounts,
});
export type InviteResendResponse = z.infer<typeof InviteResendResponse>;

// Any text is read, so a link that was cut short gets the same answer as one that ran out.
export const InviteOpenParams = z.object({ token: z.string().min(1).max(INVITE_LIMITS.token) });
export type InviteOpenParams = z.infer<typeof InviteOpenParams>;

/**
 * A link that does not work answers `not_found`, and why is not told apart, with one exception:
 * `details` holds this when the person already came in through the link, so the page can send
 * them to sign in. Only the whole link gets it, and nothing about the person comes with it.
 */
export const INVITE_ACCEPTED = { path: 'invite', message: 'accepted' } as const;

/**
 * The invited person's sign-in account, as the page behind their link needs it. `needs_password`:
 * it was made with the invite and they choose its first password here. `ready`: it has one, so
 * they sign in. `none`: there is nothing to choose here, because this install makes no accounts
 * (the organisation's own sign-in knows its people) or no account is waiting for this person.
 */
export const INVITE_ACCOUNTS = ['none', 'needs_password', 'ready'] as const;
export const InviteAccount = z.enum(INVITE_ACCOUNTS);
export type InviteAccount = z.infer<typeof InviteAccount>;

/**
 * What the page behind a link shows before sign-in. Only the holder of a working link gets it.
 * `account` is left out by an API from before it was added: read that as `none`.
 */
export const InviteOpenResponse = z.object({
  organisationName: z.string(),
  email: z.string(),
  landing: InviteLanding,
  account: InviteAccount.optional(),
});
export type InviteOpenResponse = z.infer<typeof InviteOpenResponse>;

/** The first password of the account an invite made. Taken as typed, spaces and all. */
export const InvitePasswordBody = z.strictObject({
  password: z.string().min(INVITE_LIMITS.passwordMin).max(INVITE_LIMITS.passwordMax),
});
export type InvitePasswordBody = z.infer<typeof InvitePasswordBody>;

/** The password was set: the person signs in with it next. */
export const InvitePasswordResponse = z.object({ account: z.literal('ready') });
export type InvitePasswordResponse = z.infer<typeof InvitePasswordResponse>;

/**
 * Why a first password is refused, besides input that is not valid (`validation_failed`):
 * - `not_found`: the link does not work, answered as opening it is.
 * - `conflict`: the link works but no password can be chosen. `details` holds the account under
 *   `INVITE_PASSWORD_PATHS.account`: `ready` when it already has a password, `none` otherwise.
 * - `too_many_requests`: too many tries with this link. Wait, then try again.
 * - `auth_unavailable`: the sign-in server did not answer, or not in time. The password may have
 *   been set all the same, so trying again can be answered by `conflict` with `ready`.
 */
export const INVITE_PASSWORD_ERRORS = [
  'not_found',
  'conflict',
  'too_many_requests',
  'auth_unavailable',
] as const satisfies readonly ErrorCode[];

/**
 * The `path` of a detail in such a refusal. A password the sign-in server's rules refuse is a
 * `validation_failed` under `password`, the same path as one this shape refuses.
 */
export const INVITE_PASSWORD_PATHS = { password: 'body.password', account: 'account' } as const;

export const MailStatusResponse = z.object({ configured: z.boolean() });
export type MailStatusResponse = z.infer<typeof MailStatusResponse>;
