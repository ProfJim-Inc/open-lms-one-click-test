import { INVITE_ACCEPTED, INVITE_PASSWORD_PATHS } from '@open-lms/contracts';
import {
  type BatchRefusal,
  type HeldRefusalReason,
  type Refusal,
  type RelinkOutcome,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { refusalOf } from '../people/answer.js';
import { held } from '../routes/org-tree-answers.js';

/** One answer for a link that ran out, was cancelled or never existed: none is told apart. */
export const linkGone = (): ApiError =>
  new ApiError(
    'not_found',
    'This invite link is no longer valid. Ask your administrator for a new one.',
  );

/** For the whole link of an invite the person came in through, so the page sends them to sign in. */
export const linkAccepted = (): ApiError =>
  new ApiError('not_found', 'This invite was already accepted. Sign in to continue.', [
    { ...INVITE_ACCEPTED },
  ]);

const NO_PASSWORD_HERE = {
  ready: 'This account already has a password. Sign in with it.',
  none: 'A password cannot be chosen through this link. Ask your administrator how to sign in.',
};

/** The link works, but there is no first password to choose. The detail tells a screen which. */
export const noPasswordHere = (account: 'ready' | 'none'): ApiError =>
  new ApiError('conflict', NO_PASSWORD_HERE[account], [
    { path: INVITE_PASSWORD_PATHS.account, message: account },
  ]);

const NOT_ACCEPTED = 'The sign-in server does not accept this password. Choose a different one.';

/** Answered as input that is not valid, under the same path as a password of the wrong length. */
export const passwordRefused = (rule?: string): ApiError =>
  new ApiError('validation_failed', 'Some of the input is not valid', [
    { path: INVITE_PASSWORD_PATHS.password, message: rule ?? NOT_ACCEPTED },
  ]);

export const tooManyTries = (): ApiError =>
  new ApiError(
    'too_many_requests',
    'Too many tries with this link. Wait a few minutes, then try again.',
  );

/** Carries no cause: what the sign-in server said is logged where it was asked, by ids. */
export const signInServerDown = (): ApiError =>
  new ApiError('auth_unavailable', 'Sign-in is not available right now. Try again shortly.');

export const nothingToCancel = (): ApiError =>
  new ApiError('conflict', 'This person holds no invite to cancel');

const HELD = [
  'unit_not_found',
  'person_not_found',
  'deactivated',
  'not_held',
  'held_by_source',
  'busy',
] as const satisfies readonly HeldRefusalReason[];
const isHeld = (reason: BatchRefusal): reason is HeldRefusalReason =>
  (HELD as readonly string[]).includes(reason);
// Never reached when inviting: nothing is removed.
const NOT_REMOVING = { notHeld: 'Nothing to remove', heldBySource: 'Kept by its source' };

/** Throws why a whole list was refused, in the words adding a person or a member by hand uses. */
export function refuseBatch(reason: BatchRefusal): never {
  if (isHeld(reason)) {
    held({ refused: reason }, NOT_REMOVING);
  }
  throw refusalOf(reason as Refusal);
}

type Refused = Extract<RelinkOutcome, { ok: false }>;

export function relinkRefusal(outcome: Refused): ApiError {
  if (outcome.refused === 'no_invite') {
    return new ApiError('conflict', 'This person is not waiting to sign in, so no invite is sent');
  }
  if (outcome.refused === 'too_soon') {
    return new ApiError(
      'too_many_requests',
      'An invite was sent to this person a moment ago. Try again shortly.',
      [{ path: 'nextResendAt', message: outcome.nextAt.toISOString() }],
    );
  }
  return refusalOf(outcome.refused);
}
