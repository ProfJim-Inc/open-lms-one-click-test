import { z } from 'zod';
import {
  AUDIT_LIMITS,
  AuditEventsPage,
  AuditEventsQuery,
  AuditExportQuery,
} from '@open-lms/contracts';
import { listAuditEvents, type AuditFilter, type Database } from '@open-lms/db';
import { auditCsv } from '../audit-log/csv.js';
import { decodeCursor, encodeCursor } from '../audit-log/cursor.js';
import { ApiError } from '../errors.js';
import { CSV_TYPE, sendCsv } from '../http/csv.js';
import { type Api } from '../http/route.js';

function filterOf(query: AuditExportQuery): Omit<AuditFilter, 'limit'> {
  const { subjectType, subjectId } = query;
  return {
    actorType: query.actorType,
    actorId: query.actorId,
    subject: subjectType && subjectId ? { type: subjectType, id: subjectId } : undefined,
    actions: query.action,
    from: query.from,
    to: query.to,
  };
}

const pageOf = ({ limit, cursor }: AuditEventsQuery): Pick<AuditFilter, 'limit' | 'after'> => ({
  limit,
  after: cursor === undefined ? undefined : decodeCursor(cursor),
});

const TOO_LONG =
  'This search takes too long. Narrow it down by time, by who made the change or by action.';
const TOO_MANY = `One file holds up to ${AUDIT_LIMITS.exportRows} records. Narrow it down by time, by who made the change or by action.`;

// Ids, action names and times only: what was looked at, never a name or an email.
function filtersLogged(query: AuditEventsQuery): Record<string, unknown> {
  const { cursor, limit: _limit, ...filters } = query;
  return { ...filters, nextPage: cursor !== undefined };
}

/** The same records as the list, for the same people, as one file. Refused rather than cut short. */
function registerExport(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/audit-events/export',
    access: 'audit.read',
    query: AuditExportQuery,
    response: z.string(),
    sends: [CSV_TYPE],
    statuses: [200],
    send: (csv, _req, res) => Promise.resolve(sendCsv(res, 'audit-log.csv', csv)),
    cacheControl: 'no-store',
    handler: async ({ principal, query, log }) => {
      const filter = { ...filterOf(query), limit: AUDIT_LIMITS.exportRows };
      const outcome = await listAuditEvents(db(), principal.organisationId, filter);
      const page = 'refused' in outcome ? undefined : outcome.page;
      const refused = page === undefined || page.next !== null;
      const records = refused ? 0 : page.events.length;
      log({ level: 'info', msg: 'audit log exported', ...query, records, refused });
      if (refused) {
        throw new ApiError('query_too_broad', page === undefined ? TOO_LONG : TOO_MANY);
      }
      return auditCsv(page.events);
    },
  });
}

/** Reading is not itself an audit record: the log lines here are the trail of who looked. */
export function registerAuditEventRoutes(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/audit-events',
    access: 'audit.read',
    query: AuditEventsQuery,
    response: AuditEventsPage,
    cacheControl: 'no-store',
    handler: async ({ principal, query, log }) => {
      const outcome = await listAuditEvents(db(), principal.organisationId, {
        ...filterOf(query),
        ...pageOf(query),
      });
      log({
        level: 'info',
        msg: 'audit log read',
        ...filtersLogged(query),
        refused: 'refused' in outcome,
      });
      if ('refused' in outcome) {
        throw new ApiError('query_too_broad', TOO_LONG);
      }
      const { events, next } = outcome.page;
      return { items: events, nextCursor: next ? encodeCursor(next) : null };
    },
  });
  registerExport(api, db);
}
