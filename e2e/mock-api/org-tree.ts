// The organisation tree in the mock API. Each access token has its own copy of the tree, so tests
// that change it do not see each other.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Person } from '@open-lms/contracts';
import { setTimeout as wait } from 'node:timers/promises';
import { manages, seedTree, type StoredUnit, type Tree } from './org-tree-data.ts';
import type { UsedBy } from './org-tree-change.ts';
import { changeManager } from './org-tree-managers.ts';
import { changeMember } from './org-tree-members.ts';
import { failure, route, type Answer } from './org-tree-routes.ts';
import { BROKEN_REQUEST_ID, PEOPLE, UNREACHABLE } from './personas.ts';

/** What a test can make the tree's routes do for one token (see helpers/org-tree-api.ts). */
export type OrgTreeControl =
  | { op: 'fail'; mode: 'down' | 'broken' | null }
  | { op: 'slow'; ms: number }
  /** Changes a unit behind the page's back, as another admin would. */
  | { op: 'edit'; id: string; patch: Partial<StoredUnit> }
  | { op: 'remove'; id: string }
  /** Makes a person a manager of a unit behind the page's back, as another admin would. */
  | { op: 'manage'; unitId: string; personId: string }
  /** Leaves a new organisation with no units at all. */
  | { op: 'clear' };

interface State {
  tree: Tree;
  failure: 'down' | 'broken' | null;
  slowMs: number;
  /** Every request served, as "METHOD path?query". */
  log: string[];
}
const BEARER = /^Bearer (.+)$/;
const NONCE = /~.*$/;
const states = new Map<string, State>();

function stateFor(token: string): State {
  const state = states.get(token) ?? { tree: seedTree(), failure: null, slowMs: 0, log: [] };
  states.set(token, state);
  return state;
}

type Count = (token: string, unitId: string) => number;
const counts: Record<keyof UsedBy, Count> = { mappings: () => 0, rules: () => 0 };

/** Tells the tree how to count what another part of the mock keeps about a unit. */
export function countUses(kind: keyof UsedBy, count: Count): void {
  counts[kind] = count;
}

/** The tree of one token's organisation, for the other routes that read it. */
export const treeNow = (token: string): Tree => stateFor(token).tree;

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text === '' ? {} : (JSON.parse(text) as unknown);
}

/**
 * Reads the people of one token's organisation. Given by the server, because the people routes
 * read the tree and so cannot be read from here.
 */
export type PeopleOf = (token: string) => readonly Person[];

interface Asked {
  req: IncomingMessage;
  url: URL;
  token: string;
  peopleOf: PeopleOf;
}

async function answer({ req, url, token, peopleOf }: Asked): Promise<Answer | null> {
  const key = token.replace(NONCE, '');
  const state = stateFor(token);
  const method = req.method ?? 'GET';
  state.log.push(`${method} ${url.pathname}${url.search}`);
  await wait(state.slowMs);
  if (key === UNREACHABLE || state.failure === 'down') {
    return null;
  }
  if (state.failure === 'broken') {
    return failure('internal');
  }
  if (!Object.hasOwn(PEOPLE, key)) {
    return failure('unauthenticated');
  }
  const person = PEOPLE[key as keyof typeof PEOPLE];
  const scene = { tree: state.tree, people: peopleOf(token), caller: person };
  return (
    changeManager(scene, method, url.pathname) ??
    changeMember(state.tree, person, method, url.pathname) ??
    route(state.tree, person, {
      method,
      url,
      body: await readJson(req),
      usedBy: (id) => ({ mappings: counts.mappings(token, id), rules: counts.rules(token, id) }),
    })
  );
}

type Manage = Extract<OrgTreeControl, { op: 'manage' }>;

function makeManager(tree: Tree, people: readonly Person[], { unitId, personId }: Manage): void {
  const person = people.find(({ id }) => id === personId);
  if (person) {
    const { id, displayName, email, status } = person;
    tree.holders.push(manages(unitId, { id, displayName, email, status }));
  }
}

function control(state: State, command: OrgTreeControl, people: readonly Person[]): void {
  const { units } = state.tree;
  if (command.op === 'fail') {
    state.failure = command.mode;
  } else if (command.op === 'slow') {
    state.slowMs = command.ms;
  } else if (command.op === 'edit') {
    Object.assign(units.get(command.id) ?? {}, command.patch);
  } else if (command.op === 'remove') {
    units.delete(command.id);
  } else if (command.op === 'manage') {
    makeManager(state.tree, people, command);
  } else {
    state.tree = { units: new Map(), members: [], holders: [] };
  }
}

/** Whether one token's tree holds this unit, for the other routes that name units. */
export const hasUnitNow = (token: string, id: string): boolean =>
  stateFor(token).tree.units.has(id);

const CONTROL_PATH = '/__org-tree/control';
const LOG_PATH = '/__org-tree/log';
export const isOrgTreePath = (pathname: string): boolean =>
  /^\/(?:__org-tree|org-units)(?:\/|$)/.test(pathname);

/** Answers one request for the tree, or one of a test's control requests. */
export async function answerOrgTree(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  peopleOf: PeopleOf,
): Promise<void> {
  const asked = url.searchParams.get('token') ?? '';
  const state = stateFor(asked);
  let result: Answer | null;
  if (url.pathname === LOG_PATH) {
    result = { status: 200, body: { log: state.log } };
  } else if (url.pathname === CONTROL_PATH) {
    control(state, (await readJson(req)) as OrgTreeControl, peopleOf(asked));
    result = { status: 200, body: { status: 'ok' } };
  } else {
    const token = BEARER.exec(req.headers.authorization ?? '')?.[1] ?? '';
    result = await answer({ req, url, token, peopleOf });
  }
  if (result === null) {
    req.socket.destroy();
    return;
  }
  res.writeHead(result.status, {
    'content-type': 'application/json',
    'x-request-id': BROKEN_REQUEST_ID,
  });
  res.end(result.body === undefined ? undefined : JSON.stringify(result.body));
}
