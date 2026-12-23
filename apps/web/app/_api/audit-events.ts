import 'server-only';
import { AuditEventsPage } from '@open-lms/contracts';
import { callAdminApi, type ApiResult as AdminResult, type ApiSession } from './admin-call';
import { callApi, type ApiCallContext, type ApiResult } from './call';
import { callApiFile } from './call-file';

/** The newest changes in the audit log, newest first. */
export const fetchRecentEvents = (
  limit: number,
  context?: ApiCallContext,
): Promise<ApiResult<AuditEventsPage>> =>
  callApi(
    {
      method: 'GET',
      path: '/audit-events',
      query: { limit: String(limit) },
      shape: AuditEventsPage,
    },
    context,
  );

/** One page of the audit log, newest first. `query` is the API's own query string. */
export const fetchAuditEvents = (
  query: string,
  session?: ApiSession,
): Promise<AdminResult<AuditEventsPage>> =>
  callAdminApi({ path: `/audit-events?${query}`, shape: AuditEventsPage }, session);

/** The log as a CSV file. `query` holds the filters only, as the API takes them. */
export const fetchAuditCsv = (
  query: string,
  context?: ApiCallContext,
): Promise<ApiResult<ArrayBuffer>> =>
  callApiFile({ method: 'GET', path: `/audit-events/export?${query}` }, context);
