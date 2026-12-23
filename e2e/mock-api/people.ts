// The people routes of the mock API: the same paths, statuses and error codes as the real one
// (apps/api/src/routes/people.ts). Each access token has its own copy of the organisation, so
// tests that change people do not see each other.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import type { MailOutcome, Permission, Person } from '@open-lms/contracts';
import { failure, invalid, withBody, withId, type Answer, type SentCode } from './answers.ts';
import { GROUP_ROUTES } from './groups.ts';
import { seedGroups, type MockGroup } from './groups-data.ts';
import { INVITE_ROUTES } from './invites.ts';
import { IMPORT_ROUTES } from './people-import.ts';
import type { CodeState } from './people-import-code.ts';
import { treeNow } from './org-tree.ts';
import { seedPeople } from './people-data.ts';
import { readChanges, readNewPerson, readQuery, readRole } from './people-input.ts';
import { holdsUnitRole, listed, peopleOverUnits, unitRolesOf, unitsOf } from './people-teams.ts';
import {
  createPerson,
  deactivatePerson,
  giveRole,
  listPeople,
  NO_ROLE,
  permissionsOf,
  reactivatePerson,
  removeRole,
  updatePerson,
  type Outcome,
  type Refusal,
  type Scene,
} from './people-rules.ts';
import {
  BROKEN_REQUEST_ID,
  FAILURES,
  PEOPLE,
  UNREACHABLE,
  type MockFailure,
  type MockPerson,
} from './personas.ts';

/** What a test can make the people routes do for one token (see helpers/people-api.ts). */
export type PeopleFailureMode = 'down' | 'broken' | 'forbidden';
export type PeopleControl =
  | { op: 'fail'; mode: PeopleFailureMode | null }
  | { op: 'slow'; q: string; ms: number }
  | { op: 'edit'; id: string; patch: Partial<Person> }
  | { op: 'remove'; id: string }
  | { op: 'editGroup'; id: string; patch: Partial<MockGroup> }
  | { op: 'removeGroup'; id: string }
  /** How every invite mail goes from now on. `not_configured` also turns `/mail/status` off. */
  | { op: 'mail'; mode: MailOutcome }
  /** Whether the install was told its web address. Without it no invite link can be made. */
  | { op: 'web'; known: boolean }
  /** Whether invites make each person's sign-in account, as the answers to an invite say. */
  | { op: 'accounts'; made: boolean }
  /** While held, an import of a file gets no answer. */
  | { op: 'holdImport'; held: boolean }
  /** An import of a file is saved, but its answer never comes, as when a proxy cuts it off. */
  | { op: 'importUnanswered' }
  /** How sign-in stands with those an import makes an admin or auditor, in turn. */
  | { op: 'importCodes'; states: CodeState[] }
  /** The list answers as if nobody had been added yet. */
  | { op: 'clear' };

export interface State {
  people: Person[];
  groups: MockGroup[];
  failure: PeopleFailureMode | null;
  slow: { q: string; ms: number } | null;
  nobodyListed: boolean;
  mail: MailOutcome;
  webKnown: boolean;
  /** As an install whose invites make each person's sign-in account. */
  makesAccounts: boolean;
  importHeld: boolean;
  importUnanswered: boolean;
  /** Nothing where the install does not manage its sign-in accounts. */
  importCodes: CodeState[] | null;
  /** Every people request served, as "METHOD path?query". */
  log: string[];
}

export interface Call {
  state: State;
  /** The caller's token: it names their copy of the organisation tree too. */
  token: string;
  /** Set when the people are only those of the caller's teams: the role over them is the access. */
  overUnits?: true;
  actorId: string;
  query: URLSearchParams;
  body: unknown;
}
export interface Route {
  method: string;
  pattern: RegExp;
  access: Permission;
  /** A role over a unit opens it too, for the people of that unit and below. */
  overUnits?: true;
  /** The body is a file, read as text. */
  file?: true;
  run: (call: Call, parts: string[]) => Answer | Promise<Answer>;
}

const BEARER = /^Bearer (.+)$/;
const NONCE = /~.*$/;
const callerOf = (token: string) => PEOPLE[token.replace(NONCE, '') as keyof typeof PEOPLE];
const CONTROL_PATH = '/__people/control';
const LOG_PATH = '/__people/log';
const states = new Map<string, State>();

const REFUSAL_CODES: Record<Refusal, SentCode> = {
  not_found: 'not_found',
  not_allowed: 'forbidden',
  above_actor: 'forbidden',
  role_above_actor: 'forbidden',
  deactivated: 'conflict',
  self: 'forbidden',
  own_admin_role: 'forbidden',
  last_holder: 'conflict',
  email_taken: 'conflict',
  email_fixed: 'conflict',
};

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const people = seedPeople();
  const fresh: State = {
    people,
    groups: seedGroups(people),
    failure: null,
    slow: null,
    nobodyListed: false,
    mail: 'sent',
    webKnown: true,
    makesAccounts: false,
    importHeld: false,
    importUnanswered: false,
    importCodes: null,
    log: [],
  };
  states.set(token, fresh);
  return fresh;
}

export const personaFailure = ({ status, code }: MockFailure): Answer => ({
  status,
  body: { error: { code, message: `mock ${code}`, requestId: BROKEN_REQUEST_ID } },
});
// Only someone still waiting to sign in holds an invite, whatever is kept about an earlier one.
const shown = (person: Person): Person =>
  person.status === 'invited' ? person : { ...person, invite: null };
const answerOf = (outcome: Outcome, status = 200): Answer =>
  outcome.ok ? { status, body: shown(outcome.person) } : failure(REFUSAL_CODES[outcome.refused]);
const sceneOf = (call: Call, permission: Permission): Scene => ({
  people: call.state.people,
  actorId: call.actorId,
  permission,
  now: new Date().toISOString(),
});

async function list(call: Call): Promise<Answer> {
  const filter = readQuery(call.query);
  if (!filter.ok) {
    return invalid(filter);
  }
  if (call.state.slow && call.state.slow.q === filter.value.q) {
    await wait(call.state.slow.ms);
  }
  const people = call.state.nobodyListed ? [] : call.state.people.map(shown);
  // A role over one unit counts: its holder is not only a learner.
  const asked =
    filter.value.role === NO_ROLE
      ? people.filter((person) => !holdsUnitRole(treeNow(call.token), person.id))
      : people;
  const { items, nextCursor } = listPeople(asked, filter.value);
  const tree = treeNow(call.token);
  const units = unitsOf(callerOf(call.token));
  return {
    status: 200,
    body: { items: items.map((person) => listed(tree, units, person)), nextCursor },
  };
}

const MANAGE: Permission = 'people.manage';
const READ: Permission = 'people.read';
const MANAGE_ROLES: Permission = 'roles.manage';
const ONE = String.raw`\/people\/([^/]+)`;

const ROUTES: Route[] = [
  { method: 'GET', pattern: /^\/people$/, access: READ, overUnits: true, run: list },
  {
    method: 'POST',
    pattern: /^\/people$/,
    access: MANAGE,
    run: (call) =>
      withBody(readNewPerson(call.body), (given) =>
        answerOf(createPerson(sceneOf(call, MANAGE), given), 201),
      ),
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${ONE}$`),
    access: READ,
    overUnits: true,
    run: (call, parts) =>
      withId(parts, (id) => {
        const person = call.state.people.find((candidate) => candidate.id === id);
        return person ? { status: 200, body: shown(person) } : failure('not_found');
      }),
  },
  {
    method: 'PATCH',
    pattern: new RegExp(`^${ONE}$`),
    access: MANAGE,
    run: (call, parts) =>
      withId(parts, (id) =>
        withBody(readChanges(call.body), (given) =>
          answerOf(updatePerson(sceneOf(call, MANAGE), id, given)),
        ),
      ),
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${ONE}\\/(deactivate|reactivate)$`),
    access: MANAGE,
    run: (call, parts) =>
      withId(parts, (id) => {
        const act = parts[1] === 'deactivate' ? deactivatePerson : reactivatePerson;
        return answerOf(act(sceneOf(call, MANAGE), id));
      }),
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${ONE}\\/unit-roles$`),
    access: MANAGE_ROLES,
    run: (call, parts) =>
      withId(parts, (id) =>
        call.state.people.some((person) => person.id === id)
          ? { status: 200, body: unitRolesOf(treeNow(call.token), id) }
          : failure('not_found'),
      ),
  },
  ...(['PUT', 'DELETE'] as const).map((method): Route => ({
    method,
    pattern: new RegExp(`^${ONE}\\/roles\\/([^/]+)$`),
    access: MANAGE_ROLES,
    run: (call, parts) =>
      withId(parts, (id) =>
        withBody(readRole(parts[1] ?? ''), (role) => {
          const act = method === 'PUT' ? giveRole : removeRole;
          return answerOf(act(sceneOf(call, MANAGE_ROLES), id, role));
        }),
      ),
  })),
  ...GROUP_ROUTES,
  ...INVITE_ROUTES,
  ...IMPORT_ROUTES,
];

export function send(res: ServerResponse, { status, body }: Answer): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': BROKEN_REQUEST_ID });
  res.end(status === 204 ? undefined : JSON.stringify(body));
}

async function readText(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readJson(req: IncomingMessage): Promise<unknown> {
  const text = await readText(req);
  return text === '' ? {} : (JSON.parse(text) as unknown);
}

/** The commands that change how the routes answer, not who is there. True when it was one. */
function setAnswering(state: State, command: PeopleControl): boolean {
  if (command.op === 'fail') {
    state.failure = command.mode;
  } else if (command.op === 'mail') {
    state.mail = command.mode;
  } else if (command.op === 'web') {
    state.webKnown = command.known;
  } else if (command.op === 'accounts') {
    state.makesAccounts = command.made;
  } else if (command.op === 'holdImport') {
    state.importHeld = command.held;
  } else if (command.op === 'importUnanswered') {
    state.importUnanswered = true;
  } else if (command.op === 'importCodes') {
    state.importCodes = command.states;
  } else if (command.op === 'slow') {
    state.slow = { q: command.q, ms: command.ms };
  } else if (command.op === 'clear') {
    state.nobodyListed = true;
  } else {
    return false;
  }
  return true;
}

function control(state: State, command: PeopleControl): void {
  if (setAnswering(state, command)) {
    return;
  }
  if (command.op === 'remove') {
    state.people = state.people.filter((person) => person.id !== command.id);
  } else if (command.op === 'removeGroup') {
    state.groups = state.groups.filter((group) => group.id !== command.id);
  } else if (command.op === 'editGroup') {
    const group = state.groups.find((candidate) => candidate.id === command.id);
    Object.assign(group ?? {}, command.patch);
  } else if (command.op === 'edit') {
    const person = state.people.find((candidate) => candidate.id === command.id);
    Object.assign(person ?? {}, command.patch);
  }
}

async function answerControl(req: IncomingMessage, url: URL): Promise<Answer> {
  const state = stateFor(url.searchParams.get('token') ?? '');
  if (url.pathname === LOG_PATH) {
    return { status: 200, body: { log: state.log } };
  }
  control(state, (await readJson(req)) as PeopleControl);
  return { status: 200, body: { status: 'ok' } };
}

export const tokenOf = (req: IncomingMessage): string =>
  BEARER.exec(req.headers.authorization ?? '')?.[1] ?? '';

export function whoCalls(req: IncomingMessage): { token: string; actorId: string } | MockFailure {
  const token = tokenOf(req);
  const key = token.replace(NONCE, '');
  if (Object.hasOwn(PEOPLE, key)) {
    return { token, actorId: PEOPLE[key as keyof typeof PEOPLE].id };
  }
  return Object.hasOwn(FAILURES, key)
    ? FAILURES[key as keyof typeof FAILURES]
    : { status: 401, code: 'unauthenticated' };
}

async function bodyOf({ method, file }: Route, req: IncomingMessage): Promise<unknown> {
  if (file) {
    return readText(req);
  }
  return method === 'POST' || method === 'PATCH' ? readJson(req) : {};
}

async function run(
  route: Route,
  call: Call,
  parts: string[],
  req: IncomingMessage,
): Promise<Answer> {
  const me = call.state.people.find((person) => person.id === call.actorId);
  if (me?.status === 'deactivated') {
    return failure('deactivated');
  }
  const allowed = permissionsOf(me?.roles.map((held) => held.role) ?? []).includes(route.access);
  if (!allowed && !call.overUnits) {
    return failure('forbidden');
  }
  try {
    call.body = await bodyOf(route, req);
  } catch {
    return failure('bad_json');
  }
  return route.run(call, parts);
}

/** For a caller who sees people only through a role over units: the call, with those people. */
function overUnits(route: Route, call: Call): Call {
  const mine = route.overUnits ? peopleOverUnits(callerOf(call.token), treeNow(call.token)) : null;
  return mine ? { ...call, overUnits: true, state: { ...call.state, people: mine } } : call;
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer | null> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const state = stateFor(caller.token);
  state.log.push(`${req.method} ${url.pathname}${url.search}`);
  if (state.failure === 'down') {
    return null;
  }
  if (state.failure) {
    return failure(state.failure === 'broken' ? 'internal' : 'forbidden');
  }
  for (const route of ROUTES) {
    const parts = route.method === req.method ? route.pattern.exec(url.pathname) : null;
    if (parts) {
      const call: Call = { state, ...caller, query: url.searchParams, body: {} };
      const result = await run(route, overUnits(route, call), parts.slice(1), req);
      return state.importUnanswered && url.pathname === '/people/import' ? null : result;
    }
  }
  return failure('not_found');
}

const sameNames = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((name) => other.includes(name));

/**
 * `/me` for a token whose test changed the signed-in person's own roles: the roles and
 * permissions as they are now. Otherwise the persona as written, unknown names and all.
 */
export function meNow(token: string, persona: MockPerson): MockPerson {
  const stored = states.get(token)?.people.find((person) => person.id === persona.id);
  const roles = stored?.roles.map((held) => held.role);
  return roles === undefined || sameNames(roles, persona.roles)
    ? persona
    : { ...persona, roles, permissions: permissionsOf(roles) };
}

/** The people of one token's organisation, for the other routes that name people. */
export const peopleNow = (token: string): Person[] => stateFor(token).people;
export const groupsNow = (token: string): MockGroup[] => stateFor(token).groups;

/** What the signed-in person may do, as `/me` says it for this token. */
export function permissionsNow(token: string): string[] {
  const key = token.replace(NONCE, '');
  return Object.hasOwn(PEOPLE, key)
    ? meNow(token, PEOPLE[key as keyof typeof PEOPLE]).permissions
    : [];
}

/** The people and groups routes, which share one organisation per token. */
export const isPeoplePath = (pathname: string): boolean =>
  /^\/(?:people|groups|invites|mail)(?:\/|$)/.test(pathname) || pathname.startsWith('/__people/');

/** Answers one people request, or one of a test's control requests. */
export async function answerPeople(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const token = tokenOf(req);
  if (token.replace(NONCE, '') === UNREACHABLE) {
    req.socket.destroy();
    return;
  }
  const isControl = url.pathname === CONTROL_PATH || url.pathname === LOG_PATH;
  const result = isControl ? await answerControl(req, url) : await answer(req, url);
  if (result === null) {
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
