import 'server-only';
import { sendInvitePassword, type PasswordAnswer } from '../../_api/invite-password';
import { passwordProblem, type PasswordProblem } from '../_state/password-rules';

export type PasswordResult =
  | PasswordAnswer
  /** Stopped here by the length rule the page also checks, so the API was not asked. */
  | { kind: 'invalid'; problem: PasswordProblem };

/**
 * Creates the first password of the account an invite made. Both arguments come from a browser,
 * so both are read again here. The password goes on as typed and is kept nowhere.
 */
export async function createPassword(token: unknown, password: unknown): Promise<PasswordResult> {
  if (typeof token !== 'string') {
    return { kind: 'link_gone' };
  }
  const typed = typeof password === 'string' ? password : '';
  const problem = passwordProblem(typed);
  if (problem) {
    return { kind: 'invalid', problem };
  }
  const answer = await sendInvitePassword(token, typed);
  if (answer.kind === 'set') {
    console.info('Invite: a first password was created.');
  }
  return answer;
}
