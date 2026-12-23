import 'server-only';
import { IssuedScimToken, ScimTokenList, type NewScimTokenBody } from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const TOKENS = '/admin/scim/tokens';
const one = (id: string): string => `${TOKENS}/${encodeURIComponent(id)}`;

/** Every account sync token, newest first, revoked ones included. */
export const fetchScimTokens = (session?: ApiSession): Promise<ApiResult<ScimTokenList>> =>
  callAdminApi({ path: TOKENS, shape: ScimTokenList }, session);

export const createScimToken = (
  body: NewScimTokenBody,
  session?: ApiSession,
): Promise<ApiResult<IssuedScimToken>> =>
  callAdminApi({ method: 'POST', path: TOKENS, body, shape: IssuedScimToken }, session);

// The API answers a revoke with no body, which reads as null.
export const revokeScimToken = (id: string, session?: ApiSession): Promise<ApiResult<null>> =>
  callAdminApi({ method: 'DELETE', path: one(id), shape: z.null() }, session);
