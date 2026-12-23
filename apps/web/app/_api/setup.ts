import 'server-only';
import { Setup, type CompleteSetup } from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const PATH = '/admin/setup';

export const fetchSetup = (session?: ApiSession): Promise<ApiResult<Setup>> =>
  callAdminApi({ path: PATH, shape: Setup }, session);

export const putSetup = (body: CompleteSetup, session?: ApiSession): Promise<ApiResult<Setup>> =>
  callAdminApi({ path: PATH, method: 'PUT', body, shape: Setup }, session);
