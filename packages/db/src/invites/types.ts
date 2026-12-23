import { type HeldRefusalReason } from '../held-by-hand.js';
import { type Outcome, type PeoplePolicy, type Refusal } from '../people/types.js';
import { type INVITE_MAIL_OUTCOMES } from '../schema.js';

export type InviteMailOutcome = (typeof INVITE_MAIL_OUTCOMES)[number];

/** `people` decides who may invite, `roles` who may give the role that goes with an invite. */
export interface InviteRules {
  people: PeoplePolicy;
  roles: PeoplePolicy;
}

export interface NewInvite {
  email: string;
  /** SHA-256 of the link's token, in hex. */
  tokenHash: string;
}

/** What every link made in one request shares. */
export interface LinkTerms {
  now: Date;
  expiresAt: Date;
  /** The shortest time, in milliseconds, between two links for the same person. */
  minGapMs: number;
}

export interface NewLink extends LinkTerms {
  /** SHA-256 of the link's token, in hex. */
  tokenHash: string;
}

export interface InviteBatch extends LinkTerms {
  invites: NewInvite[];
  role?: string;
  unitId?: string;
}

/** What decides the way back for a deactivated person, and whether the inviter may take it. */
export interface DeactivatedHolder {
  /** Reactivating gives someone who signed in before their access back; anyone else waits again. */
  signedIn: boolean;
  /** The inviter may change this person, by the rule every change to a person goes through. */
  manageable: boolean;
}

export type InvitedRow =
  /** `wasWaiting`: they were here before this invite, and may hold more than the role in it. */
  | {
      email: string;
      outcome: 'invited';
      personId: string;
      inviteId: string;
      wasWaiting?: true;
    }
  /**
   * No id when the address is taken as a sync's user name and not as anyone's email.
   * `deactivated`: there only for a deactivated person, who cannot be invited as they are.
   */
  | {
      email: string;
      outcome: 'already_member';
      personId?: string;
      deactivated?: DeactivatedHolder;
    };

export type BatchRefusal = Refusal | HeldRefusalReason;

/**
 * All of it was written, or none: a refusal leaves no person, role, place or invite behind.
 * `busy`: another request was changing the same people, and this one can be sent again.
 */
export type BatchOutcome = { ok: true; rows: InvitedRow[] } | { ok: false; refused: BatchRefusal };

export interface Relinked {
  inviteId: string;
  email: string;
  sentAt: Date;
  sendCount: number;
}

/** `no_invite`: the person has signed in or is deactivated, so there is nobody to invite. */
export type RelinkTried =
  | { ok: true; invite: Relinked }
  | { ok: false; refused: 'no_invite' }
  | { ok: false; refused: 'too_soon'; nextAt: Date };

export type RelinkOutcome = RelinkTried | { ok: false; refused: Refusal };

/** `no_invite`: nothing to cancel, because the person holds no invite or is not waiting to sign in. */
export type CancelOutcome = Outcome | { ok: false; refused: 'no_invite' };

export interface InviteSummary {
  sentAt: Date;
  expiresAt: Date;
  sendCount: number;
  /** Empty when the mail server was never heard back from. */
  mail: InviteMailOutcome | null;
}

export interface RoleHeldAnywhere {
  role: string;
  orgUnitId: string | null;
}

/** What a working link leads to. */
export interface OpenInvite {
  inviteId: string;
  personId: string;
  organisationId: string;
  organisationName: string;
  email: string;
  roles: RoleHeldAnywhere[];
}

/** An invite the person came in through. Ids only. */
export interface AcceptedLink {
  inviteId: string;
  personId: string;
}
