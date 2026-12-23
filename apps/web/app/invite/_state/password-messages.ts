import type { PasswordResult } from '../_actions/create-password';
import * as C from '../_ui/copy';
import type { Problems } from './password-rules';

/** The line under each field that has something wrong with it. */
export interface FieldErrors {
  password?: string;
  confirm?: string;
}

/** How the form ends: every one of these takes its place with another card. */
export type Ending = 'created' | 'link_gone' | 'joined' | 'has_password' | 'no_account';
export type FormProblem = keyof typeof C.FORM_PROBLEMS;

export type Outcome =
  | { kind: 'ended'; ending: Ending }
  | { kind: 'fields'; errors: FieldErrors }
  /** Nothing is wrong with what was typed, so the form stays as it is and can be sent again. */
  | { kind: 'problem'; problem: FormProblem };

export function errorsOf({ password, confirm }: Problems): FieldErrors {
  return {
    ...(password ? { password: C.PASSWORD_PROBLEMS[password] } : {}),
    ...(confirm ? { confirm: C.CONFIRM_PROBLEMS[confirm] } : {}),
  };
}

/** What the page does with the server's answer about a first password. */
export function outcomeOf(result: PasswordResult): Outcome {
  switch (result.kind) {
    case 'set':
      return { kind: 'ended', ending: 'created' };
    case 'refused':
      return { kind: 'fields', errors: { password: result.message ?? C.NOT_ACCEPTED } };
    case 'invalid':
      return { kind: 'fields', errors: errorsOf({ password: result.problem }) };
    case 'wait':
    case 'unavailable':
      return { kind: 'problem', problem: result.kind };
    default:
      return { kind: 'ended', ending: result.kind };
  }
}
