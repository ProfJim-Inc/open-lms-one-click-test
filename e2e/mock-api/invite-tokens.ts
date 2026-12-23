// The invite links that always answer the same way, for a journey that starts at the page behind
// one. This module imports nothing: the specs read it when they are listed, which CI does before
// anything is built.
export const INVITE_TOKENS = {
  /** From before accounts were made with an invite: the answer does not mention one. */
  learner: 'mock-invite-learner',
  admin: 'mock-invite-admin',
  /** Any token the mock never made answers like this one. */
  stale: 'mock-invite-stale',
  /** The person already came in through it. */
  joined: 'mock-invite-joined',
  ready: 'mock-invite-ready',
  none: 'mock-invite-none',
  /** The account needs its first password, and takes one. */
  password: 'mock-invite-password',
  // Each of these opens like `password`; something happens before the password is sent.
  passwordSet: 'mock-invite-password-set',
  passwordNone: 'mock-invite-password-none',
  passwordExpired: 'mock-invite-password-expired',
  passwordJoined: 'mock-invite-password-joined',
  passwordBusy: 'mock-invite-password-busy',
  /** Fails once for each `~<anything>` a test adds to it, then takes the password. */
  passwordDown: 'mock-invite-password-down',
} as const;
