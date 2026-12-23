import 'server-only';
import { MAX_PAGE_SIZE, MyPathDetail, MyPaths } from '@open-lms/contracts';
import { callApi, type ApiCallContext, type ApiResult } from './call';

/** The signed-in person's learning paths, soonest due first. One page holds more than anyone has. */
export const listMyPaths = (context?: ApiCallContext): Promise<ApiResult<MyPaths>> =>
  callApi(
    {
      method: 'GET',
      path: '/me/learning-paths',
      query: { limit: String(MAX_PAGE_SIZE) },
      shape: MyPaths,
    },
    context,
  );

/** One of them, with its courses in order. `id` comes from the list. */
export const readMyPath = (
  id: string,
  context?: ApiCallContext,
): Promise<ApiResult<MyPathDetail>> =>
  callApi(
    { method: 'GET', path: `/me/learning-paths/${encodeURIComponent(id)}`, shape: MyPathDetail },
    context,
  );
