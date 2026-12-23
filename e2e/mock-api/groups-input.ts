// Reads a groups request the way the real API's shapes do (packages/contracts/src/groups.ts).
import type { ErrorDetail } from '@open-lms/contracts';
import { GROUP_LIMITS, type GroupFields, type GroupsFilter } from './groups-rules.ts';
import { bad, failed, readCursor, readId, type Read } from './people-input.ts';
import type { Position } from './people-rules.ts';

const CONTROL = /\p{Cc}/u;
const CONTROL_BUT_LINES = /[^\P{Cc}\t\n\r]/u;
const INVISIBLE = /[\u00AD\u061C\u200B\u200E\u200F\u2060\u202A-\u202E\u2066-\u2069]/u;

type Fields = Record<string, unknown>;

function fieldsOf(body: unknown, known: readonly string[]): Fields | undefined {
  const plain = typeof body === 'object' && body !== null && !Array.isArray(body);
  return plain && Object.keys(body).every((key) => known.includes(key))
    ? (body as Fields)
    : undefined;
}

function readName(value: unknown): string | undefined {
  const name = typeof value === 'string' ? value.normalize('NFC').replace(/\s+/gu, ' ').trim() : '';
  const fits = name.length > 0 && name.length <= GROUP_LIMITS.name;
  return fits && !CONTROL.test(name) && !INVISIBLE.test(name) ? name : undefined;
}

/** Null is no description; undefined is one the API refuses. */
function readDescription(value: unknown): string | null | undefined {
  if (value === null) {
    return null;
  }
  const text = typeof value === 'string' ? value.normalize('NFC').trim() : undefined;
  if (
    text === undefined ||
    text.length > GROUP_LIMITS.description ||
    CONTROL_BUT_LINES.test(text)
  ) {
    return undefined;
  }
  return text === '' ? null : text;
}

export function readGroupChanges(body: unknown): Read<GroupFields> {
  const fields = fieldsOf(body, ['name', 'description']);
  if (!fields || Object.keys(fields).length === 0) {
    return failed(bad('body'));
  }
  const value: GroupFields = {};
  const details: ErrorDetail[] = [];
  if (fields.name !== undefined) {
    value.name = readName(fields.name);
    details.push(...(value.name === undefined ? [bad('body.name')] : []));
  }
  if (fields.description !== undefined) {
    value.description = readDescription(fields.description);
    details.push(...(value.description === undefined ? [bad('body.description')] : []));
  }
  return details.length > 0 ? failed(...details) : { ok: true, value };
}

export function readNewGroup(body: unknown): Read<GroupFields & { name: string }> {
  const read = readGroupChanges(body);
  if (!read.ok) {
    return read;
  }
  const { name } = read.value;
  return name === undefined
    ? failed(bad('body.name'))
    : { ok: true, value: { ...read.value, name } };
}

export function readPersonIds(body: unknown): Read<string[]> {
  const given = fieldsOf(body, ['personIds'])?.personIds;
  const reads = Array.isArray(given) ? given.map((id) => readId(String(id))) : [];
  const ids = reads.flatMap((read) => (read.ok ? [read.value] : []));
  const fits = ids.length > 0 && ids.length === reads.length && ids.length <= GROUP_LIMITS.batch;
  return fits ? { ok: true, value: [...new Set(ids)] } : failed(bad('body.personIds'));
}

function searchOf(query: URLSearchParams): Read<string | undefined> {
  const q = query.get('q')?.trim();
  const wrong = q !== undefined && (q === '' || q.length > GROUP_LIMITS.search || CONTROL.test(q));
  return wrong ? failed(bad('query.q')) : { ok: true, value: q };
}

function limitOf(query: URLSearchParams): Read<number> {
  const limit = Number(query.get('limit') ?? GROUP_LIMITS.defaultPageSize);
  const fits = Number.isInteger(limit) && limit >= 1 && limit <= GROUP_LIMITS.pageSize;
  return fits ? { ok: true, value: limit } : failed(bad('query.limit'));
}

type ReadPosition = (cursor: string) => Position | undefined;

function afterOf(query: URLSearchParams, read: ReadPosition): Read<Position | undefined> {
  const cursor = query.get('cursor');
  if (cursor === null) {
    return { ok: true, value: undefined };
  }
  const after = cursor.length <= GROUP_LIMITS.cursor ? read(cursor) : undefined;
  return after ? { ok: true, value: after } : failed(bad('query.cursor'));
}

/** `read` finds the place a cursor names; a list of members has cursors of its own kind. */
export function readGroupsQuery(
  query: URLSearchParams,
  read: ReadPosition = readCursor,
): Read<GroupsFilter> {
  const [q, limit, after] = [searchOf(query), limitOf(query), afterOf(query, read)];
  if (q.ok && limit.ok && after.ok) {
    return { ok: true, value: { q: q.value, limit: limit.value, after: after.value } };
  }
  return failed(...[q, limit, after].flatMap((read) => (read.ok ? [] : read.details)));
}
