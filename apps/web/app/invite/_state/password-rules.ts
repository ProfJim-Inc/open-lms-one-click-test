import { INVITE_LIMITS } from '@open-lms/contracts';

export type PasswordProblem = 'empty' | 'short' | 'long';
export type ConfirmProblem = 'empty' | 'mismatch';
export const PASSWORD_FIELDS = ['password', 'confirm'] as const;
export type PasswordFieldName = (typeof PASSWORD_FIELDS)[number];

export interface Typed {
  password: string;
  confirm: string;
}

export interface Problems {
  password?: PasswordProblem;
  confirm?: ConfirmProblem;
}

/** The API's own length rule, so nobody waits for an answer that is already known. */
export function passwordProblem(password: string): PasswordProblem | undefined {
  if (password.length === 0) {
    return 'empty';
  }
  if (password.length < INVITE_LIMITS.passwordMin) {
    return 'short';
  }
  return password.length > INVITE_LIMITS.passwordMax ? 'long' : undefined;
}

function confirmProblem({ password, confirm }: Typed): ConfirmProblem | undefined {
  if (confirm.length === 0) {
    return 'empty';
  }
  return confirm === password ? undefined : 'mismatch';
}

/** What is wrong with each field. A password is taken as typed, so nothing is trimmed. */
export function problemsOf(typed: Typed): Problems {
  const password = passwordProblem(typed.password);
  const confirm = confirmProblem(typed);
  return { ...(password ? { password } : {}), ...(confirm ? { confirm } : {}) };
}

/** The field the focus goes to. */
export const firstInvalid = (problems: Problems): PasswordFieldName | undefined =>
  PASSWORD_FIELDS.find((field) => problems[field] !== undefined);
