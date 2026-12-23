/** One call to the sign-in server, as a log names it. */
export type Step =
  | 'token'
  | 'lookup'
  | 'create'
  | 'credentials'
  | 'links'
  | 'password'
  | 'roles'
  | 'role_offer'
  | 'role';

export type FaultReason =
  'timeout' | 'unreachable' | 'status' | 'unreadable' | 'ambiguous' | 'no_role';

export interface FaultAt {
  step?: Step;
  status?: number;
}

const SAID: Record<FaultReason, (at: FaultAt) => string> = {
  timeout: () => 'the sign-in server did not answer in time',
  unreachable: () => 'the sign-in server could not be reached',
  status: ({ step, status }) => `the sign-in server answered ${status} to ${step}`,
  unreadable: ({ step }) => `the sign-in server's answer to ${step} could not be read`,
  ambiguous: () => 'more than one sign-in account has this address',
  no_role: () => 'the sign-in server offers no such role to give',
};

/**
 * The sign-in server could not do what was asked. Its message is one of the fixed ones above and
 * it keeps no cause, so it is safe to log: an address, a fetch error or a body can hold an email
 * address, a token or the secret.
 */
export class AccountsFault extends Error {
  readonly step?: Step;
  readonly status?: number;

  constructor(
    readonly reason: FaultReason,
    at: FaultAt = {},
  ) {
    super(SAID[reason](at));
    this.name = 'AccountsFault';
    this.step = at.step;
    this.status = at.status;
  }
}
