import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { type Request } from 'express';
import { verifyScimToken, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';

const BEARER = /^Bearer (scim_([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\.[\w-]{43})$/i;
const digest = (token: string) => createHash('sha256').update(token).digest();

// Only the random selector is public. No organisation or person is encoded in the bearer.
export function newScimToken() {
  const id = randomUUID();
  const token = `scim_${id}.${randomBytes(32).toString('base64url')}`;
  return { id, token, tokenHash: digest(token).toString('hex') };
}

export async function authenticateScim(
  db: () => Database,
  req: Request,
): Promise<{ id: string; organisationId: string }> {
  const match = BEARER.exec(req.headers.authorization ?? '');
  const caller = match && (await verifyScimToken(db(), match[2], digest(match[1])));
  if (!caller) {
    throw new ApiError('unauthenticated', 'A valid SCIM bearer token is required');
  }
  return caller;
}
