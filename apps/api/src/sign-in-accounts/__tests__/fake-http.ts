import { AccountsFault } from '../fault.js';
import { type Http, type HttpAnswer, type HttpRequest } from '../http.js';
import { type AccountSettings } from '../settings.js';

export const SETTINGS: AccountSettings = {
  baseUrl: 'http://keycloak:8080',
  realm: 'lms',
  clientId: 'lms-accounts',
  clientSecret: 'a-very-secret-value',
  adminRole: 'lms-admin',
};
export const TOKEN_URL = 'http://keycloak:8080/realms/lms/protocol/openid-connect/token';
export const ADMIN = 'http://keycloak:8080/admin/realms/lms';

type Scripted = HttpAnswer | Error | ((request: HttpRequest) => HttpAnswer | Error);

export interface FakeHttp {
  http: Http;
  /** Every request made, in order. */
  asked: HttpRequest[];
  /** The next answers, used once each in order. With none left the request fails the test. */
  next: (...answers: Scripted[]) => void;
}

/** An `Http` that answers from a script and keeps what it was asked. */
export function fakeHttp(...first: Scripted[]): FakeHttp {
  const script = [...first];
  const asked: HttpRequest[] = [];
  return {
    asked,
    next: (...answers) => void script.push(...answers),
    http: (request) => {
      asked.push(request);
      const scripted = script.shift();
      if (scripted === undefined) {
        return Promise.reject(new Error(`no answer scripted for ${request.method} ${request.url}`));
      }
      const answer = typeof scripted === 'function' ? scripted(request) : scripted;
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
  };
}

export const ok = (body?: unknown, status = 200): HttpAnswer => ({ status, body });
export const tokenAnswer = (token = 'token-1', expiresIn: unknown = 300): HttpAnswer =>
  ok({ access_token: token, expires_in: expiresIn, token_type: 'Bearer' });

/** The fault a promise is rejected with. Fails the test when it is anything else. */
export async function faultOf(run: Promise<unknown>): Promise<AccountsFault> {
  const err = await run.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(err instanceof AccountsFault)) {
    throw new Error('no fault was thrown', { cause: err });
  }
  return err;
}
