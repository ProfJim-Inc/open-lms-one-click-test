import 'server-only';
import { fetchAuditCsv } from '../../../../../_api/audit-events';
import { parseAuditState, toApiFilters } from '../_state/address';

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'text/csv; charset=utf-8',
  'Content-Disposition': 'attachment; filename="audit-log.csv"',
  'X-Content-Type-Options': 'nosniff',
};
const BAD_GATEWAY = 502;
const FIRST_FAILURE_STATUS = 400;

/** The records the page's address stands for, as a file; a failure is its status and no more. */
export async function exportCsv(params: URLSearchParams): Promise<Response> {
  const state = parseAuditState(Object.fromEntries(params));
  const answer = await fetchAuditCsv(toApiFilters(state));
  if (answer.ok) {
    return new Response(answer.data, { headers: HEADERS });
  }
  const { status } = answer.failure;
  return new Response(null, {
    status: status >= FIRST_FAILURE_STATUS ? status : BAD_GATEWAY,
    headers: { 'Cache-Control': 'no-store' },
  });
}
