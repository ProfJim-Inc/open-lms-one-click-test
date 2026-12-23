// The sign-in settings routes of the mock API: group to role mappings and sync tokens, with the
// same paths, permissions and statuses as the real ones. Each access token has its own copy.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Permission } from '@open-lms/contracts';
import { failure, withId, type Answer } from './answers.ts';
import { countUses } from './org-tree.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';
import { seedSignIn, type SignInState } from './sign-in-data.ts';
import {
  addMapping,
  changeMapping,
  issueToken,
  listMappings,
  listTokens,
  removeMapping,
  revokeToken,
} from './sign-in-rules.ts';

/** What a test can do to one token's settings: `clear` starts it with nothing listed. */
export interface SignInControl {
  op: 'clear';
}

interface Call {
  state: SignInState;
  body: unknown;
  now: string;
}
interface Route {
  method: string;
  pattern: RegExp;
  access: Permission;
  run: (call: Call, parts: string[]) => Answer;
}

const MAPPINGS = /^\/admin\/group-role-mappings$/;
const ONE_MAPPING = /^\/admin\/group-role-mappings\/([^/]+)$/;
const TOKENS = /^\/admin\/scim\/tokens$/;
const ONE_TOKEN = /^\/admin\/scim\/tokens\/([^/]+)$/;
const ROLES: Permission = 'roles.manage';
const PLATFORM: Permission = 'platform.manage';
const CONTROL_PATH = '/__sign-in/control';
const WITH_BODY = new Set(['POST', 'PATCH']);
const states = new Map<string, SignInState>();

const ROUTES: Route[] = [
  { method: 'GET', pattern: MAPPINGS, access: ROLES, run: ({ state }) => listMappings(state) },
  {
    method: 'POST',
    pattern: MAPPINGS,
    access: ROLES,
    run: ({ state, body, now }) => addMapping(state, body, now),
  },
  {
    method: 'PATCH',
    pattern: ONE_MAPPING,
    access: ROLES,
    run: ({ state, body }, parts) => withId(parts, (id) => changeMapping(state, id, body)),
  },
  {
    method: 'DELETE',
    pattern: ONE_MAPPING,
    access: ROLES,
    run: ({ state }, parts) => withId(parts, (id) => removeMapping(state, id)),
  },
  { method: 'GET', pattern: TOKENS, access: PLATFORM, run: ({ state }) => listTokens(state) },
  {
    method: 'POST',
    pattern: TOKENS,
    access: PLATFORM,
    run: ({ state, body, now }) => issueToken(state, body, now),
  },
  {
    method: 'DELETE',
    pattern: ONE_TOKEN,
    access: PLATFORM,
    run: ({ state, now }, parts) => withId(parts, (id) => revokeToken(state, id, now)),
  },
];

function stateFor(token: string): SignInState {
  const state = states.get(token) ?? seedSignIn();
  states.set(token, state);
  return state;
}

countUses(
  'mappings',
  (token, unitId) =>
    stateFor(token).mappings.filter(({ orgUnitId }) => orgUnitId === unitId).length,
);

async function bodyOf(req: IncomingMessage): Promise<unknown | undefined> {
  try {
    return WITH_BODY.has(req.method ?? '') ? await readJson(req) : {};
  } catch {
    return undefined;
  }
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  for (const route of ROUTES) {
    const parts = route.method === req.method ? route.pattern.exec(url.pathname) : null;
    if (!parts) {
      continue;
    }
    if (!permissionsNow(caller.token).includes(route.access)) {
      return failure('forbidden');
    }
    const body = await bodyOf(req);
    const call = { state: stateFor(caller.token), body, now: new Date().toISOString() };
    return body === undefined ? failure('bad_json') : route.run(call, parts.slice(1));
  }
  return failure('not_found');
}

async function control(req: IncomingMessage, url: URL): Promise<Answer> {
  const command = (await readJson(req)) as SignInControl;
  if (command.op === 'clear') {
    states.set(url.searchParams.get('token') ?? '', { mappings: [], tokens: [] });
  }
  return { status: 200, body: { status: 'ok' } };
}

export const isSignInPath = (pathname: string): boolean =>
  /^\/admin\/(?:group-role-mappings|scim\/tokens)(?:\/|$)/.test(pathname) ||
  pathname === CONTROL_PATH;

/** Answers one sign-in settings request, or one of a test's control requests. */
export async function answerSignIn(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  send(res, url.pathname === CONTROL_PATH ? await control(req, url) : await answer(req, url));
}
