import 'server-only';
import { apiBaseUrl } from '../_auth/session';
import { streamToken } from '../_auth/stream-token';
import type { ApiCallContext } from './call';

/** For a route that passes a file on: `proxy.ts` leaves it out, so nothing has renewed the session. */
export async function contextOfStream(): Promise<ApiCallContext> {
  const session = await streamToken();
  return {
    token: session.kind === 'token' ? session.token : null,
    renewalPending: session.kind === 'auth_unavailable',
    baseUrl: apiBaseUrl(),
  };
}
