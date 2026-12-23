// The rules of the sign-in settings routes, as the real API has them
// (apps/api/src/routes/group-role-mappings.ts and scim-tokens.ts, packages/db for the refusals).
import { randomBytes, randomUUID } from 'node:crypto';
import {
  GroupRoleMappingChangesBody,
  NewGroupRoleMappingBody,
  type GroupRoleMapping,
} from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import type { MockSyncToken, SignInState } from './sign-in-data.ts';

const LABEL_MAX = 200;
const CONTROL = /\p{Cc}/u;

const ok = (body: unknown, status = 200): Answer => ({ status, body });
const invalid = (...paths: string[]): Answer =>
  failure(
    'validation_failed',
    paths.map((path) => ({ path, message: 'Invalid input' })),
  );
const pathsOf = (issues: readonly { path: PropertyKey[] }[]): string[] => [
  ...new Set(issues.map(({ path }) => ['body', ...path.map(String)].join('.'))),
];

type Grant = Pick<GroupRoleMapping, 'groupPath' | 'role' | 'orgUnitId'>;
const sameGrant = (one: Grant, other: Grant): boolean =>
  one.groupPath === other.groupPath && one.role === other.role && one.orgUnitId === other.orgUnitId;

export function listMappings({ mappings }: SignInState): Answer {
  const items = [...mappings].sort(
    (a, b) => a.groupPath.localeCompare(b.groupPath) || a.role.localeCompare(b.role),
  );
  return ok({ items });
}

export function addMapping(state: SignInState, body: unknown, now: string): Answer {
  const read = NewGroupRoleMappingBody.safeParse(body);
  if (!read.success) {
    return invalid(...pathsOf(read.error.issues));
  }
  const grant = { ...read.data, orgUnitId: read.data.orgUnitId ?? null };
  if (state.mappings.some((mapping) => sameGrant(mapping, grant))) {
    return failure('conflict');
  }
  const created = { id: randomUUID(), ...grant, createdAt: now };
  state.mappings.push(created);
  return ok(created, 201);
}

export function changeMapping(state: SignInState, id: string, body: unknown): Answer {
  const read = GroupRoleMappingChangesBody.safeParse(body);
  if (!read.success) {
    return invalid(...pathsOf(read.error.issues));
  }
  const current = state.mappings.find((mapping) => mapping.id === id);
  if (!current) {
    return failure('not_found');
  }
  const changes = Object.fromEntries(
    Object.entries(read.data).filter(([, value]) => value !== undefined),
  );
  const next: GroupRoleMapping = { ...current, ...changes };
  if (state.mappings.some((mapping) => mapping !== current && sameGrant(mapping, next))) {
    return failure('conflict');
  }
  return ok(Object.assign(current, next));
}

export function removeMapping(state: SignInState, id: string): Answer {
  const at = state.mappings.findIndex((mapping) => mapping.id === id);
  if (at < 0) {
    return failure('not_found');
  }
  state.mappings.splice(at, 1);
  return ok(null, 204);
}

export const listTokens = ({ tokens }: SignInState): Answer => ok({ items: tokens });

/** The name of a new token: null for none, undefined for one the API refuses. */
function labelOf(value: unknown): string | null | undefined {
  if (value === undefined) {
    return null;
  }
  const label = typeof value === 'string' ? value.trim() : '';
  return label.length > 0 && label.length <= LABEL_MAX && !CONTROL.test(label) ? label : undefined;
}

export function issueToken(state: SignInState, body: unknown, now: string): Answer {
  const given = (body ?? {}) as Record<string, unknown>;
  if (Object.keys(given).some((key) => key !== 'label')) {
    return invalid('body');
  }
  const label = labelOf(given.label);
  if (label === undefined) {
    return invalid('body.label');
  }
  const created: MockSyncToken = {
    id: randomUUID(),
    label,
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null,
  };
  // Newest first, as the real list is.
  state.tokens.unshift(created);
  return ok({ ...created, token: `scim_${randomBytes(24).toString('base64url')}` }, 201);
}

export function revokeToken(state: SignInState, id: string, now: string): Answer {
  const token = state.tokens.find((candidate) => candidate.id === id);
  if (!token) {
    return failure('not_found');
  }
  // A repeat leaves the first time alone.
  token.revokedAt ??= now;
  return ok(null, 204);
}
