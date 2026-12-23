import { createHash, randomBytes } from 'node:crypto';

/** How long a launch's address works. Long enough for a day's sitting with breaks. */
export const TOKEN_SECONDS = 12 * 60 * 60;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

/** The secret in a launch's address. Only its hash is stored. */
export function newToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashOf(token) };
}

/** The hash to look a launch up by, or undefined for anything that is not a token. */
export const hashOfSent = (sent: unknown): string | undefined =>
  typeof sent === 'string' && TOKEN.test(sent) ? hashOf(sent) : undefined;
