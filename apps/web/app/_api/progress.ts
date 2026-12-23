import 'server-only';
import { LearningSummary, UnitProgressList } from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

/** Learning over a period, for the people this person may see. `query` is the API's own. */
export const fetchLearningSummary = (
  query: string,
  session?: ApiSession,
): Promise<ApiResult<LearningSummary>> =>
  callAdminApi({ path: `/progress/summary?${query}`, shape: LearningSummary }, session);

/** One page of units, each with how far its people are. */
export const fetchUnitProgress = (
  query: string,
  session?: ApiSession,
): Promise<ApiResult<UnitProgressList>> =>
  callAdminApi({ path: `/progress/units?${query}`, shape: UnitProgressList }, session);
