import { type Http, type HttpAnswer } from './http.js';
import { type AccountSettings } from './settings.js';
import { type Tokens } from './token.js';

export interface AdminRequest {
  method: 'GET' | 'POST' | 'PUT';
  /** Under the realm's admin address, starting with a slash. */
  path: string;
  /** Sent as JSON. */
  body?: unknown;
}

/** One call to the realm's admin API as the service client. Answers every status as it is. */
export type AdminCall = (request: AdminRequest) => Promise<HttpAnswer>;

const UNAUTHORISED = 401;

export function adminCalls(settings: AccountSettings, http: Http, tokens: Tokens): AdminCall {
  const realm = `${settings.baseUrl}/admin/realms/${encodeURIComponent(settings.realm)}`;
  const send = async ({ method, path, body }: AdminRequest): Promise<HttpAnswer> => {
    const authorization = `Bearer ${await tokens.get()}`;
    const headers = { authorization, accept: 'application/json' };
    return body === undefined
      ? http({ method, url: realm + path, headers })
      : http({
          method,
          url: realm + path,
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
  };
  return async (request) => {
    const answer = await send(request);
    if (answer.status !== UNAUTHORISED) {
      return answer;
    }
    // The token was ended early on the server, by a restart or by hand. One new one is tried.
    tokens.forget();
    return send(request);
  };
}
