import 'server-only';
import { Overview } from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

/** The figures the admin area counts over the organisation, or over the caller's own units. */
export const fetchOverview = (
  timeoutMs?: number,
  session?: ApiSession,
): Promise<ApiResult<Overview>> =>
  callAdminApi({ path: '/admin/overview', shape: Overview, timeoutMs }, session);
