import 'server-only';
import { z } from 'zod';
import { safeReturnTo } from './return-to';

/** What this browser must bring back from Keycloak, kept in a cookie while the person signs in. */
export const ATTEMPT_COOKIE = 'lms_sign_in';
export const ATTEMPT_PATH = '/auth';
export const ATTEMPT_SECONDS = 1800;

// The cookie is not signed, so the page to return to is checked again when it comes back.
const Attempt = z.object({
  state: z.string(),
  verifier: z.string(),
  returnTo: z.string().transform(safeReturnTo),
});
export type SignInAttempt = z.infer<typeof Attempt>;

export const packAttempt = (attempt: SignInAttempt): string =>
  Buffer.from(JSON.stringify(attempt)).toString('base64url');

export function unpackAttempt(value: string | undefined): SignInAttempt | null {
  try {
    return Attempt.parse(JSON.parse(Buffer.from(value ?? '', 'base64url').toString()));
  } catch {
    return null;
  }
}
