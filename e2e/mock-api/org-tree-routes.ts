// The organisation tree's routes: the same paths, permissions, statuses and error codes as the real
// API (apps/api/src/routes/org-units.ts, org-unit-members.ts and org-unit-roles.ts).
import type {
  CreateOrgUnitBody,
  ErrorCode,
  ErrorDetail,
  Permission,
  UpdateOrgUnitBody,
} from '@open-lms/contracts';
import {
  createUnit,
  deleteUnit,
  MAX_LEVELS,
  updateUnit,
  type InUse,
  type Outcome,
  type UnitRefusal,
  type UsedBy,
} from './org-tree-change.ts';
import type { Tree } from './org-tree-data.ts';
import {
  covers,
  findUnit,
  listHolders,
  listMembers,
  listUnits,
  type Scope,
} from './org-tree-read.ts';
import { BROKEN_REQUEST_ID, type MockPerson } from './personas.ts';

export interface Answer {
  status: number;
  body?: unknown;
}
interface Call {
  tree: Tree;
  scope: Scope;
  query: URLSearchParams;
  body: unknown;
  usedBy?: (id: string) => UsedBy;
}
interface Route {
  method: string;
  pattern: RegExp;
  access: Permission;
  run: (call: Call, id: string) => Answer;
}

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const STATUS: Partial<Record<ErrorCode, number>> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 400,
  conflict: 409,
  internal: 500,
};

export const failure = (code: ErrorCode, details?: ErrorDetail[]): Answer => ({
  status: STATUS[code] ?? 500,
  body: {
    error: {
      code,
      message: `mock ${code}: this text must never reach the page`,
      ...(details ? { details } : {}),
      requestId: BROKEN_REQUEST_ID,
    },
  },
});
const noUnit = (): Answer => failure('not_found');

// The real API names only these in a refusal; every other 409 is told apart by its words.
function detailsOf(refused: UnitRefusal, inUse: InUse | undefined): ErrorDetail[] | undefined {
  if (refused === 'name_taken') {
    return [{ path: 'body.name', message: 'This name is taken' }];
  }
  if (refused === 'parent_not_found') {
    return [{ path: 'body.parentId', message: 'No unit has this id' }];
  }
  if (refused === 'too_deep') {
    return [{ path: 'depth', message: String(MAX_LEVELS) }];
  }
  return inUse
    ? Object.entries(inUse)
        .filter(([, count]) => count > 0)
        .map(([path, count]) => ({ path, message: `${count}` }))
    : undefined;
}

function answerTo<T>(outcome: Outcome<T>, status: number): Answer {
  if (outcome.ok) {
    return { status, body: outcome.value ?? undefined };
  }
  const { refused, inUse } = outcome;
  const missing = refused === 'not_found' || refused === 'parent_not_found';
  return failure(missing ? 'not_found' : 'conflict', detailsOf(refused, inUse));
}

function pagingOf(query: URLSearchParams): { cursor?: string; limit: number } {
  const limit = Number(query.get('limit') ?? DEFAULT_LIMIT);
  return {
    cursor: query.get('cursor') ?? undefined,
    limit: Math.min(Math.max(1, limit), MAX_LIMIT),
  };
}

const found = (value: unknown): Answer => (value ? { status: 200, body: value } : noUnit());
const inScope = ({ tree, scope }: Call, id: string, run: () => Answer): Answer =>
  covers(tree, scope, id) ? run() : noUnit();
const now = (): string => new Date().toISOString();

const ALL = /^\/org-units$/;
const ONE = /^\/org-units\/([^/]+)$/;
const ROUTES: readonly Route[] = [
  {
    method: 'GET',
    pattern: ALL,
    access: 'people.read',
    run: ({ tree, scope, query }) =>
      found(
        listUnits(tree, scope, {
          ...pagingOf(query),
          parentId: query.get('parentId') ?? undefined,
          q: query.get('q') ?? undefined,
        }),
      ),
  },
  {
    method: 'GET',
    pattern: ONE,
    access: 'people.read',
    run: ({ tree, scope }, id) => found(findUnit(tree, scope, id)),
  },
  {
    method: 'POST',
    pattern: ALL,
    access: 'org.manage',
    run: ({ tree, body }) => answerTo(createUnit(tree, body as CreateOrgUnitBody, now()), 201),
  },
  {
    method: 'PATCH',
    pattern: ONE,
    access: 'org.manage',
    run: ({ tree, body }, id) =>
      answerTo(updateUnit(tree, id, body as UpdateOrgUnitBody, now()), 200),
  },
  {
    method: 'DELETE',
    pattern: ONE,
    access: 'org.manage',
    run: ({ tree, usedBy }, id) => answerTo(deleteUnit(tree, id, usedBy?.(id)), 204),
  },
  {
    method: 'GET',
    pattern: /^\/org-units\/([^/]+)\/members$/,
    access: 'people.read',
    run: (call, id) =>
      inScope(call, id, () =>
        found(
          listMembers(call.tree, id, {
            ...pagingOf(call.query),
            descendants: call.query.get('descendants') === 'true',
            q: call.query.get('q') ?? undefined,
          }),
        ),
      ),
  },
  {
    method: 'GET',
    pattern: /^\/org-units\/([^/]+)\/roles$/,
    access: 'roles.manage',
    run: (call, id) =>
      inScope(call, id, () => found(listHolders(call.tree, id, pagingOf(call.query)))),
  },
];

/** Where a person may use a route: nowhere, everywhere, or over the units they hold. */
function scopeOf(person: MockPerson, access: Permission): Scope | null {
  if (person.permissions.includes(access)) {
    return 'all';
  }
  const over = (person.unitRoles ?? []).filter(({ permissions }) => permissions.includes(access));
  return over.length > 0 ? over.map(({ orgUnitId }) => orgUnitId) : null;
}

export interface Asked {
  method: string;
  url: URL;
  body: unknown;
  /** What other parts of the mock keep about a unit; left out, nothing. */
  usedBy?: (id: string) => UsedBy;
}

export function route(tree: Tree, person: MockPerson, asked: Asked): Answer {
  const { method, url, body, usedBy } = asked;
  const match = ROUTES.find((one) => one.method === method && one.pattern.test(url.pathname));
  if (!match) {
    return noUnit();
  }
  const scope = scopeOf(person, match.access);
  const [, id = ''] = match.pattern.exec(url.pathname) ?? [];
  return scope === null
    ? failure('forbidden')
    : match.run({ tree, scope, query: url.searchParams, body, usedBy }, id);
}
