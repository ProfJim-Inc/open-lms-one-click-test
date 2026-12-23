import 'server-only';
import { MyName, MyNameBody } from '@open-lms/contracts';
import { callApi, type ApiCallContext, type ApiResult } from './call';

const PATH = '/me/name';

/** The signed-in person's name, and whether they may change it themselves. */
export const readMyName = (context?: ApiCallContext): Promise<ApiResult<MyName>> =>
  callApi({ method: 'GET', path: PATH, shape: MyName }, context);

/** Changes the signed-in person's own name. What arrives is read as untrusted input. */
export async function changeMyName(
  input: unknown,
  context?: ApiCallContext,
): Promise<ApiResult<MyName>> {
  const body = MyNameBody.safeParse(input);
  if (!body.success) {
    return { ok: false, failure: { code: 'validation_failed', status: 400, requestId: null } };
  }
  return callApi({ method: 'PUT', path: PATH, body: body.data, shape: MyName }, context);
}
