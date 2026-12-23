// Reads a request the way the real API's shapes do (packages/contracts/src/people.ts), and
// names what is wrong with the same `details[].path` the real API uses.
import type { ErrorDetail, PersonStatus, Role } from '@open-lms/contracts';
import { LIMITS, NO_ROLE, ROLES, type PeopleFilter, type Position } from './people-rules.ts';

export type Read<T> = { ok: true; value: T } | { ok: false; details: ErrorDetail[] };

const STATUSES: readonly PersonStatus[] = ['invited', 'active', 'deactivated'];
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CONTROL = /\p{Cc}/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SORT_NAME_MAX = Math.max(LIMITS.displayName, LIMITS.email) * 2;

export const bad = (path: string, message = 'Invalid input'): ErrorDetail => ({ path, message });
export const failed = <T>(...details: ErrorDetail[]): Read<T> => ({ ok: false, details });

function text(value: unknown, max: number): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 && trimmed.length <= max && !CONTROL.test(trimmed)
    ? trimmed
    : undefined;
}

function email(value: unknown): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return trimmed.length <= LIMITS.email && EMAIL.test(trimmed) ? trimmed : undefined;
}

/** An address as the API stores it, or nothing when it is not one. */
export const readEmail = email;

export function readId(value: string): Read<string> {
  const id = value.toLowerCase();
  return GUID.test(id) ? { ok: true, value: id } : failed(bad('params.id'));
}

export function readRole(value: string): Read<Role> {
  const role = ROLES.find((name) => name === value);
  return role ? { ok: true, value: role } : failed(bad('params.role'));
}

export function readCursor(cursor: string): Position | undefined {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    const [sortName, id] = Array.isArray(parsed) && parsed.length === 2 ? parsed : [];
    const fits = typeof sortName === 'string' && sortName.length <= SORT_NAME_MAX;
    return fits && typeof id === 'string' && GUID.test(id) ? { sortName, id } : undefined;
  } catch {
    return undefined;
  }
}

function readLimit(raw: string | null, details: ErrorDetail[]): number {
  const limit = raw === null ? LIMITS.defaultPageSize : Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > LIMITS.pageSize) {
    details.push(bad('query.limit'));
  }
  return limit;
}

function readChoice<T extends string>(
  query: URLSearchParams,
  name: string,
  allowed: readonly T[],
  details: ErrorDetail[],
): T | undefined {
  const raw = query.get(name);
  const value = allowed.find((candidate) => candidate === raw);
  if (raw !== null && value === undefined) {
    details.push(bad(`query.${name}`));
  }
  return value;
}

export function readQuery(query: URLSearchParams): Read<PeopleFilter> {
  const details: ErrorDetail[] = [];
  const rawSearch = query.get('q');
  const q = rawSearch === null ? undefined : text(rawSearch, LIMITS.search);
  if (rawSearch !== null && q === undefined) {
    details.push(bad('query.q'));
  }
  const filter: PeopleFilter = {
    q,
    status: readChoice(query, 'status', STATUSES, details),
    role: readChoice(query, 'role', [...ROLES, NO_ROLE], details),
    limit: readLimit(query.get('limit'), details),
  };
  const cursor = query.get('cursor');
  if (cursor !== null) {
    filter.after = cursor.length <= LIMITS.cursor ? readCursor(cursor) : undefined;
    if (!filter.after) {
      details.push(bad('query.cursor', 'Not a cursor this list handed out'));
    }
  }
  return details.length > 0 ? failed(...details) : { ok: true, value: filter };
}

type Fields = Record<string, unknown>;
const KNOWN_FIELDS = ['email', 'displayName'];

function asFields(body: unknown): Fields | undefined {
  const plain = typeof body === 'object' && body !== null && !Array.isArray(body);
  return plain && Object.keys(body).every((key) => KNOWN_FIELDS.includes(key))
    ? (body as Fields)
    : undefined;
}

export function readNewPerson(body: unknown): Read<{ email: string; displayName: string }> {
  const fields = asFields(body);
  if (!fields) {
    return failed(bad('body'));
  }
  const address = email(fields.email);
  const displayName = text(fields.displayName, LIMITS.displayName);
  const details = [
    ...(address === undefined ? [bad('body.email')] : []),
    ...(displayName === undefined ? [bad('body.displayName')] : []),
  ];
  return address === undefined || displayName === undefined
    ? failed(...details)
    : { ok: true, value: { email: address, displayName } };
}

export function readChanges(body: unknown): Read<{ email?: string; displayName?: string }> {
  const fields = asFields(body);
  if (!fields || Object.keys(fields).length === 0) {
    return failed(bad('body'));
  }
  const address = fields.email === undefined ? undefined : email(fields.email);
  const displayName =
    fields.displayName === undefined ? undefined : text(fields.displayName, LIMITS.displayName);
  const details = [
    ...(fields.email !== undefined && address === undefined ? [bad('body.email')] : []),
    ...(fields.displayName !== undefined && displayName === undefined
      ? [bad('body.displayName')]
      : []),
  ];
  return details.length > 0
    ? failed(...details)
    : { ok: true, value: { email: address, displayName } };
}
