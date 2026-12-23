import { AccountsFault } from './fault.js';
import { type Http } from './http.js';
import { type AccountSettings } from './settings.js';

/** The service client's access token, asked for when needed and used again while it lasts. */
export interface Tokens {
  get(): Promise<string>;
  /** After the server refused the token: the next `get` asks for a new one. */
  forget(): void;
}

interface Held {
  token: string;
  /** In milliseconds, already short of when the server lets it run out. */
  until: number;
}

// A token on its last seconds could run out on the way to the server.
const MARGIN_MS = 30_000;

async function ask(settings: AccountSettings, http: Http, now: () => number): Promise<Held> {
  const { baseUrl, realm, clientId, clientSecret } = settings;
  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });
  const { status, body } = await http({
    method: 'POST',
    url: `${baseUrl}/realms/${encodeURIComponent(realm)}/protocol/openid-connect/token`,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (status !== 200) {
    throw new AccountsFault('status', { step: 'token', status });
  }
  const { access_token: token, expires_in: seconds } = (body ?? {}) as Record<string, unknown>;
  if (typeof token !== 'string' || token === '') {
    throw new AccountsFault('unreadable', { step: 'token' });
  }
  const lasts = typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : 0;
  return { token, until: now() + lasts - MARGIN_MS };
}

/** Signs in with the client-credentials grant. Callers at the same moment share one request. */
export function tokenSource(
  settings: AccountSettings,
  http: Http,
  now: () => number = Date.now,
): Tokens {
  let held: Held | undefined;
  let asking: Promise<Held> | undefined;
  const fresh = (): Promise<Held> => {
    asking ??= ask(settings, http, now).finally(() => {
      asking = undefined;
    });
    return asking;
  };
  return {
    async get() {
      if (held && now() < held.until) {
        return held.token;
      }
      held = await fresh();
      return held.token;
    },
    forget() {
      held = undefined;
    },
  };
}
