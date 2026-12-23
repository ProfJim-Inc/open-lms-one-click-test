import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { type AddressInfo } from 'node:net';
import { asksOf, reroute, type Asks, type FakeProvider } from './testing-routes.js';

/**
 * A stand-in for a provider's sign-in and data, for tests, in the shapes its public docs show.
 * While it runs, `fetch` sends that provider's addresses here, so the real code is what is tested.
 */
export interface FakeAccounts {
  app: { clientId: string; clientSecret: string };
  asks: Asks;
  /** How it says that a sign-in is over. */
  refusal: { status: number; body: unknown };
  /** Signs the person in at the address they were sent to; answers what their browser brings back. */
  approve: (signInUrl: string, account: string, scope?: string) => { state: string; code: string };
  /** Lasting tokens that still work, and whose they are. */
  tokens: Map<string, string>;
  /** Every use of a lasting token gives a new one and ends the old. */
  renews: boolean;
  /** Added to every answer that holds a token. */
  extra: Record<string, unknown>;
  /** What it answers once a token is revoked. Left out, the answer has no body. */
  revoked?: unknown;
  /** Every request for data so far. */
  requests: string[];
  /** Answers a request for an account's data. `search` is what a search was sent. */
  data: (account: string, url: URL, search?: unknown) => unknown;
  /** Who a token belongs to, at a provider that tells its app. */
  person: (account: string) => unknown;
  /** What came with the last request to take a token back. */
  revokedWith?: Record<string, string>;
  /** Answers every request for data with this instead. */
  fail?: { status: number; body?: unknown };
  /** Addresses the person may not see. */
  closed?: (pathname: string) => boolean;
  close: () => Promise<void>;
}

interface Pending {
  account: string;
  scope: string;
  challenge: string;
  returnUrl: string;
}
interface Answer {
  status: number;
  body: unknown;
}

const send = (res: ServerResponse, { status, body }: Answer) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

async function textOf(req: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of req) {
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts).toString();
}
const formOf = async (req: IncomingMessage) => new URLSearchParams(await textOf(req));

/** What the token address was sent, or undefined when it was not asked the way it wants. */
async function askedOf(req: IncomingMessage, asks: Asks): Promise<URLSearchParams | undefined> {
  const isJson = req.headers['content-type'] === 'application/json';
  const [, basic] = req.headers.authorization?.split('Basic ') ?? [];
  if (isJson !== (asks !== 'form') || Boolean(basic) !== (asks === 'basic')) {
    return undefined;
  }
  const text = await textOf(req);
  const form = new URLSearchParams(isJson ? (JSON.parse(text) as Record<string, string>) : text);
  if (basic) {
    const [id = '', secret = ''] = atob(basic).split(':');
    form.set('client_id', id);
    form.set('client_secret', secret);
  }
  return form;
}

const REFUSED = { status: 400, body: { error: 'invalid_grant' } };
const pkce = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

function lastingFor(fake: FakeAccounts, account: string): string {
  const token = `lasting-${crypto.randomUUID()}`;
  fake.tokens.set(token, account);
  return token;
}

function refreshed(fake: FakeAccounts, form: Record<string, string>): Answer {
  const account = fake.tokens.get(form.refresh_token);
  if (!account) {
    return fake.refusal;
  }
  const body: Record<string, unknown> = { access_token: `read-${account}`, ...fake.extra };
  if (fake.renews) {
    fake.tokens.delete(form.refresh_token);
    body.refresh_token = lastingFor(fake, account);
  }
  return { status: 200, body };
}

function exchanged(
  fake: FakeAccounts,
  codes: Map<string, Pending>,
  form: Record<string, string>,
): Answer {
  const pending = codes.get(form.code);
  codes.delete(form.code);
  const { challenge, returnUrl, account, scope } = pending ?? {};
  if (!account || challenge !== pkce(form.code_verifier) || returnUrl !== form.redirect_uri) {
    return REFUSED;
  }
  const refreshToken = lastingFor(fake, account);
  const body = {
    access_token: `read-${account}`,
    refresh_token: refreshToken,
    scope,
    ...fake.extra,
  };
  return { status: 200, body };
}

function tokenAnswer(fake: FakeAccounts, codes: Map<string, Pending>, query: URLSearchParams) {
  const form = Object.fromEntries(query);
  const { clientId, clientSecret } = fake.app;
  if (form.client_id !== clientId || form.client_secret !== clientSecret) {
    return { status: 401, body: { error: 'invalid_client' } };
  }
  return form.grant_type === 'refresh_token' ? refreshed(fake, form) : exchanged(fake, codes, form);
}

async function dataAnswer(fake: FakeAccounts, req: IncomingMessage, url: URL): Promise<Answer> {
  fake.requests.push(`${req.method} ${url.pathname}${url.search}`);
  if (fake.closed?.(url.pathname)) {
    return { status: 403, body: {} };
  }
  if (fake.fail) {
    return { status: fake.fail.status, body: fake.fail.body ?? {} };
  }
  const account = req.headers.authorization?.replace('Bearer read-', '') ?? '';
  const search: unknown = req.method === 'POST' ? JSON.parse(await textOf(req)) : undefined;
  return { status: 200, body: fake.data(account, url, search) };
}

function personAnswer({ app, person }: FakeAccounts, form: URLSearchParams): Answer {
  const { client_id, client_secret, token = '' } = Object.fromEntries(form);
  return client_id === app.clientId && client_secret === app.clientSecret
    ? { status: 200, body: person(token.replace('read-', '')) }
    : { status: 401, body: {} };
}

async function answer(
  fake: FakeAccounts,
  codes: Map<string, Pending>,
  req: IncomingMessage,
): Promise<Answer> {
  const url = new URL(req.url ?? '/', 'http://fake.test');
  if (url.pathname === '/token') {
    const form = await askedOf(req, fake.asks);
    return form
      ? tokenAnswer(fake, codes, form)
      : { status: 400, body: { error: 'invalid_request' } };
  }
  if (url.pathname === '/introspect') {
    return personAnswer(fake, await formOf(req));
  }
  if (url.pathname === '/revoke') {
    fake.revokedWith = Object.fromEntries(await formOf(req));
    const { token } = fake.revokedWith;
    return { status: fake.tokens.delete(token) ? 200 : 400, body: fake.revoked };
  }
  return dataAnswer(fake, req, url);
}

function approveWith(codes: Map<string, Pending>): FakeAccounts['approve'] {
  return (signInUrl, account, scope) => {
    const asked = Object.fromEntries(new URL(signInUrl).searchParams);
    const code = `code-${crypto.randomUUID()}`;
    codes.set(code, {
      account,
      scope: scope ?? asked.scope,
      challenge: asked.code_challenge,
      returnUrl: asked.redirect_uri,
    });
    return { state: asked.state, code };
  };
}

export async function startFakeAccounts(provider: FakeProvider): Promise<FakeAccounts> {
  const codes = new Map<string, Pending>();
  const server = createServer((req, res) => {
    void answer(fake, codes, req).then((reply) => send(res, reply));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const restore = reroute(provider, `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const fake: FakeAccounts = {
    app: { clientId: 'fake-client', clientSecret: `fake-${crypto.randomUUID()}` },
    asks: asksOf(provider),
    refusal: REFUSED,
    approve: approveWith(codes),
    tokens: new Map(),
    renews: false,
    extra: {},
    requests: [],
    data: () => ({}),
    person: () => ({}),
    close: () => {
      restore();
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
  return fake;
}
