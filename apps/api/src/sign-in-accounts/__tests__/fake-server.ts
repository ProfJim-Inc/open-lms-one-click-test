import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { type AddressInfo } from 'node:net';
import { type AccountSettings } from '../settings.js';

export interface FakeUser {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  enabled: boolean;
  federationLink?: string;
  credentials: { type: string; value: string; temporary: boolean }[];
  links: { identityProvider: string }[];
  /** Names of the realm roles given to the account itself. */
  roles: string[];
}

export interface FakeRole {
  id: string;
  name: string;
}

/** A sign-in server on this machine that keeps accounts in memory and speaks the calls we make. */
export interface FakeKeycloak {
  settings: AccountSettings;
  users: FakeUser[];
  /** Every request it got, as `METHOD path`, without the query. */
  requests: string[];
  /** The shortest password its rules take. */
  rules: { minLength: number };
  /** The realm's roles. A test may take one out, or add one. */
  roles: FakeRole[];
  /**
   * `status` answers every admin call while set, `roleStatus` only a role being given,
   * `linksStatus` only the question which sign-ins are linked, and `createStatus` only an account being made. With `noAdminScope` a token is still given out,
   * and the admin calls refuse it: a service client without the scope the admin API asks for.
   */
  failing: {
    status?: number;
    hang?: boolean;
    roleStatus?: number;
    linksStatus?: number;
    createStatus?: number;
    noAdminScope?: boolean;
  };
  userOf: (email: string) => FakeUser | undefined;
  /** Ends every token it gave out, as a restart does. */
  forgetTokens: () => void;
  close: () => Promise<void>;
}

const REALM = 'lms';
const ROLE_MAPPINGS = 'role-mappings/realm';
const REALM_ROLES = ['default-roles-lms', 'lms-admin', 'offline_access'];
const CLIENT = { id: 'lms-accounts', secret: 'fake-server-secret' };

interface Asked {
  method: string;
  path: string;
  query: URLSearchParams;
  body: string;
}
type Answer = [status: number, body?: unknown];

async function read(req: IncomingMessage): Promise<Asked> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const url = new URL(req.url ?? '/', 'http://fake');
  return {
    method: req.method ?? 'GET',
    path: decodeURIComponent(url.pathname),
    query: url.searchParams,
    body: Buffer.concat(chunks).toString('utf8'),
  };
}

function send(res: ServerResponse, [status, body]: Answer): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

const shown = ({ credentials: _c, links: _l, roles: _r, ...user }: FakeUser) => user;

function listUsers(users: FakeUser[], query: URLSearchParams): Answer {
  const email = query.get('email') ?? '';
  // As the real server: without `exact`, any address that holds the text matches.
  const matches = (user: FakeUser) =>
    query.get('exact') === 'true'
      ? same(user.email, email)
      : user.email.toLowerCase().includes(email.toLowerCase());
  return [200, users.filter(matches).map(shown)];
}

function createUser(users: FakeUser[], body: string): Answer {
  const given = JSON.parse(body) as Pick<FakeUser, 'username' | 'email'> & Partial<FakeUser>;
  if (users.some((user) => same(user.email, given.email) || same(user.username, given.username))) {
    return [409, { errorMessage: 'User exists with same username or email' }];
  }
  users.push({
    id: randomUUID(),
    username: given.username,
    email: given.email.toLowerCase(),
    emailVerified: given.emailVerified ?? false,
    enabled: given.enabled ?? false,
    credentials: [],
    links: [],
    roles: ['default-roles-lms'],
  });
  return [201];
}

function resetPassword(user: FakeUser, body: string, minLength: number): Answer {
  const { value, temporary } = JSON.parse(body) as { value: string; temporary: boolean };
  if (value.length < minLength) {
    return [
      400,
      {
        error: 'invalidPasswordMinLengthMessage',
        error_description: `Invalid password: minimum length ${minLength}.`,
      },
    ];
  }
  user.credentials = [
    ...user.credentials.filter((held) => held.type !== 'password'),
    { type: 'password', value, temporary },
  ];
  return [204];
}

// As the real server: a role is found by its name, and its id has to be the one sent.
function giveRoles(fake: FakeKeycloak, user: FakeUser, body: string): Answer {
  if (fake.failing.roleStatus !== undefined) {
    return [fake.failing.roleStatus, { error: 'unknown_error' }];
  }
  const sent = JSON.parse(body) as Partial<FakeRole>[];
  const known = (one: Partial<FakeRole>) =>
    fake.roles.some((role) => role.name === one.name && role.id === one.id);
  if (!sent.every(known)) {
    return [404, { error: 'Role not found' }];
  }
  user.roles = [...new Set([...user.roles, ...sent.map((one) => one.name as string)])];
  return [204];
}

function roleMappings(fake: FakeKeycloak, asked: Asked, user: FakeUser, rest: string): Answer {
  const held = (role: FakeRole) => user.roles.includes(role.name);
  if (asked.method === 'POST' && rest === '') {
    return giveRoles(fake, user, asked.body);
  }
  if (asked.method === 'GET' && rest === '') {
    return [200, fake.roles.filter(held)];
  }
  if (asked.method === 'GET' && rest === '/available') {
    return [200, fake.roles.filter((role) => !held(role))];
  }
  return [404];
}

function readUser(fake: FakeKeycloak, user: FakeUser, what: string): Answer {
  switch (what) {
    case '':
      return [200, shown(user)];
    case 'credentials':
      return [200, user.credentials.map(({ type }) => ({ id: randomUUID(), type }))];
    case 'federated-identity':
      return fake.failing.linksStatus === undefined
        ? [200, user.links]
        : [fake.failing.linksStatus, { error: 'unknown_error' }];
    default:
      return [404];
  }
}

function aboutUser(fake: FakeKeycloak, asked: Asked, id: string, what: string): Answer {
  const user = fake.users.find((one) => one.id === id);
  if (!user) {
    return [404, { error: 'User not found' }];
  }
  if (what.startsWith(ROLE_MAPPINGS)) {
    return roleMappings(fake, asked, user, what.slice(ROLE_MAPPINGS.length));
  }
  if (asked.method === 'PUT' && what === 'reset-password') {
    return resetPassword(user, asked.body, fake.rules.minLength);
  }
  return asked.method === 'GET' ? readUser(fake, user, what) : [404];
}

function admin(fake: FakeKeycloak, asked: Asked): Answer {
  if (fake.failing.status !== undefined) {
    return [fake.failing.status, { error: 'unknown_error' }];
  }
  const [, id, what = ''] = /^\/users\/([^/]+)(?:\/(.+))?$/.exec(asked.path) ?? [];
  if (id) {
    return aboutUser(fake, asked, id, what);
  }
  if (asked.path !== '/users') {
    return [404];
  }
  if (asked.method === 'POST' && fake.failing.createStatus !== undefined) {
    return [fake.failing.createStatus, { error: 'unknown_error' }];
  }
  return asked.method === 'POST'
    ? createUser(fake.users, asked.body)
    : listUsers(fake.users, asked.query);
}

function token(fake: FakeKeycloak, tokens: Set<string>, body: string): Answer {
  const form = new URLSearchParams(body);
  const known = form.get('client_id') === CLIENT.id && form.get('client_secret') === CLIENT.secret;
  if (!known || form.get('grant_type') !== 'client_credentials') {
    return [401, { error: 'unauthorized_client' }];
  }
  const issued = `fake-token-${randomUUID()}`;
  if (!fake.failing.noAdminScope) {
    tokens.add(issued);
  }
  return [200, { access_token: issued, expires_in: 60, token_type: 'Bearer' }];
}

function route(fake: FakeKeycloak, tokens: Set<string>, req: IncomingMessage, asked: Asked) {
  const adminPath = `/admin/realms/${REALM}`;
  if (asked.path === `/realms/${REALM}/protocol/openid-connect/token`) {
    return token(fake, tokens, asked.body);
  }
  if (!asked.path.startsWith(adminPath)) {
    return [404] as Answer;
  }
  if (!tokens.has((req.headers.authorization ?? '').replace(/^Bearer /, ''))) {
    return [401, { error: 'HTTP 401 Unauthorized' }] as Answer;
  }
  return admin(fake, { ...asked, path: asked.path.slice(adminPath.length) });
}

export async function startFakeKeycloak(): Promise<FakeKeycloak> {
  const tokens = new Set<string>();
  const fake = {
    users: [],
    roles: REALM_ROLES.map((name) => ({ id: randomUUID(), name })),
    requests: [],
    rules: { minLength: 0 },
    failing: {},
    userOf: (email: string) => fake.users.find((user) => same(user.email, email)),
    forgetTokens: () => tokens.clear(),
  } as unknown as FakeKeycloak;
  const server = createServer((req, res) => {
    void read(req).then((asked) => {
      fake.requests.push(`${asked.method} ${asked.path}`);
      if (!fake.failing.hang) {
        send(res, route(fake, tokens, req, asked));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  fake.settings = {
    baseUrl: `http://127.0.0.1:${port}`,
    realm: REALM,
    clientId: CLIENT.id,
    clientSecret: CLIENT.secret,
    adminRole: 'lms-admin',
  };
  fake.close = () =>
    new Promise((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return fake;
}
