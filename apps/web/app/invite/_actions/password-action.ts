'use server';

import { createPassword, type PasswordResult } from './create-password';

// A server action, so Next.js checks that a call comes from this site before it runs, and the
// password travels in the body of a POST. Both arguments are read again as untrusted input.
export async function createPasswordAction(
  token: unknown,
  password: unknown,
): Promise<PasswordResult> {
  return createPassword(token, password);
}
