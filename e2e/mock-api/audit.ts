// The audit log route of the mock API: the same path, filters, statuses and error codes as the
// real one (apps/api/src/routes/audit-events.ts). Nothing writes to it, so tests can share it.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AuditEventsQuery,
  AuditExportQuery,
  type AuditEvent,
  type ErrorCode,
} from '@open-lms/contracts';
import { seedEvents } from './audit-data.ts';
import { permissionsOf } from './people-rules.ts';
import { BROKEN_REQUEST_ID, PEOPLE } from './personas.ts';

const BEARER = /^Bearer (.+)$/;
const NONCE = /~.*$/;
const STATUS: Partial<Record<ErrorCode, number>> = {
  unauthenticated: 401,
  forbidden: 403,
  validation_failed: 400,
  query_too_broad: 400,
};
/** A search that starts before this is one the mock stops, as the real API stops a slow one. */
const TOO_FAR_BACK = Date.UTC(2001, 0, 1);

const EXPORT_PATH = '/audit-events/export';

interface Answer {
  status: number;
  body: unknown;
}
const fail = (code: ErrorCode, paths: string[] = []): Answer => ({
  status: STATUS[code] ?? 500,
  body: {
    error: {
      code,
      message: `mock ${code}: this text must never reach the page`,
      details: paths.map((path) => ({ path, message: 'mock' })),
      requestId: BROKEN_REQUEST_ID,
    },
  },
});

type Check = (event: AuditEvent) => boolean;

/** One check per filter that was asked for. */
function checksOf(query: AuditExportQuery): Check[] {
  const { actorType, actorId, subjectType, subjectId, action, from, to } = query;
  const time = (event: AuditEvent): number => Date.parse(event.at);
  const asked: [unknown, Check][] = [
    [actorType, ({ actor }) => (actor?.type ?? 'person') === actorType],
    [actorId, ({ actor }) => actor?.id === actorId],
    [subjectId, ({ subject }) => subject.id === subjectId && subject.type === subjectType],
    [action, (event) => (action as string[] | undefined)?.includes(event.action) ?? false],
    [from, (event) => time(event) >= Date.parse(from ?? '')],
    [to, (event) => time(event) < Date.parse(to ?? '')],
  ];
  return asked.flatMap(([value, check]) => (value === undefined ? [] : [check]));
}

const CURSOR = /^after-(\d+)$/;

const tooFarBack = ({ from }: AuditExportQuery): boolean =>
  from !== undefined && Date.parse(from) < TOO_FAR_BACK;

function found(query: AuditExportQuery): AuditEvent[] {
  const checks = checksOf(query);
  return seedEvents(Date.now()).filter((event) => checks.every((check) => check(event)));
}

function rawOf(params: URLSearchParams): Record<string, unknown> {
  const names = [...new Set(params.keys())];
  return Object.fromEntries(
    names.map((name) => [name, name === 'action' ? params.getAll(name) : params.get(name)]),
  );
}

/** Enough of the real file to tell which records are in it. */
function file(params: URLSearchParams): Answer {
  const read = AuditExportQuery.safeParse(rawOf(params));
  if (!read.success) {
    return fail('validation_failed');
  }
  if (tooFarBack(read.data)) {
    return fail('query_too_broad');
  }
  const rows = found(read.data).map(({ at, action }) => `"${at}","${action}"\r\n`);
  return { status: 200, body: `"Time (UTC)","Action"\r\n${rows.join('')}` };
}

function list(params: URLSearchParams): Answer {
  const read = AuditEventsQuery.safeParse(rawOf(params));
  if (!read.success) {
    return fail(
      'validation_failed',
      read.error.issues.map(({ path }) => `query.${path.join('.')}`),
    );
  }
  const { cursor, limit } = read.data;
  const start = cursor === undefined ? '0' : CURSOR.exec(cursor)?.[1];
  if (start === undefined) {
    return fail('validation_failed', ['query.cursor']);
  }
  if (tooFarBack(read.data)) {
    return fail('query_too_broad');
  }
  const events = found(read.data);
  const end = Number(start) + limit;
  const nextCursor = end < events.length ? `after-${end}` : null;
  return { status: 200, body: { items: events.slice(Number(start), end), nextCursor } };
}

function answerFor(req: IncomingMessage, url: URL): Answer {
  const token = BEARER.exec(req.headers.authorization ?? '')?.[1] ?? '';
  const key = token.replace(NONCE, '');
  if (!Object.hasOwn(PEOPLE, key)) {
    return fail('unauthenticated');
  }
  const { roles } = PEOPLE[key as keyof typeof PEOPLE];
  const mayRead = permissionsOf(roles).includes('audit.read');
  if (!mayRead) {
    return fail('forbidden');
  }
  return url.pathname === EXPORT_PATH ? file(url.searchParams) : list(url.searchParams);
}

export const isAuditPath = (pathname: string): boolean =>
  pathname === '/audit-events' || pathname === EXPORT_PATH;

/** Answers one read of the audit log. */
export function answerAudit(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const { status, body } = answerFor(req, url);
  res.writeHead(status, {
    'content-type': typeof body === 'string' ? 'text/csv; charset=utf-8' : 'application/json',
    'x-request-id': BROKEN_REQUEST_ID,
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
