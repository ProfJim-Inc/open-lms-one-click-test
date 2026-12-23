import { type Role, type SignInCode } from '@open-lms/contracts';
import { type Log } from '../http/request-context.js';
import { secondStepFor } from '../invites/accounts.js';
import { type InviteSetup } from '../invites/setup.js';
import { withDeadline } from '../mail/deadline.js';

export type CodeSetup = Pick<
  InviteSetup,
  'accounts' | 'accountTimeoutMs' | 'accountBatchTimeoutMs'
>;

export interface RoleGiven {
  personId: string;
  email: string;
  role: Role;
  /** Reads the id their sign-in carries, null for someone who has not signed in yet. */
  signInId: () => Promise<string | null>;
}

/** The line whoever runs sign-in finds the person by when the answer itself was lost. */
export const leftByHand = (log: Log, personId: string, reason: SignInCode['state']): void =>
  log({ level: 'warn', msg: 'sign-in code left to do by hand', personId, reason });

/**
 * After someone was given `role`: has the sign-in server ask them for a one-time code when the
 * role needs one and the install asks admins for it. The role is given already, so nothing here
 * refuses it: a server that is slow, gone or refuses comes back as `unconfirmed`, and the page says
 * what to finish by hand.
 */
export async function signInCodeFor(
  { accounts, accountTimeoutMs }: Pick<CodeSetup, 'accounts' | 'accountTimeoutMs'>,
  log: Log,
  { personId, email, role, signInId }: RoleGiven,
): Promise<SignInCode | undefined> {
  const { codeLater } = accounts;
  if (!codeLater || !secondStepFor([role])) {
    return undefined;
  }
  const turnOn = async (): Promise<SignInCode['state']> =>
    codeLater.turnOn({ personId, email, signInId: await signInId() });
  const asked = turnOn().catch(() => 'unconfirmed' as const);
  const state = await withDeadline<SignInCode['state']>(
    asked,
    accountTimeoutMs,
    () => 'unconfirmed',
  );
  if (state !== 'asked') {
    leftByHand(log, personId, state);
  }
  return { state, serverRole: codeLater.serverRole };
}
