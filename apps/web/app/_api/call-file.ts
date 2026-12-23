import 'server-only';
import { z } from 'zod';
import { askApi, readAnswer, type ApiAsk, type ApiCallContext, type ApiResult } from './call';

const FILE_TIMEOUT_MS = 30_000;

/** `callApi` for an answer that is a file: its bytes as they came, or the same failures. */
export async function callApiFile(
  call: ApiAsk,
  context?: ApiCallContext,
): Promise<ApiResult<ArrayBuffer>> {
  const asked = await askApi({ timeoutMs: FILE_TIMEOUT_MS, ...call }, context);
  if (!asked.ok) {
    return asked;
  }
  if (!asked.data.ok) {
    return readAnswer(asked.data, z.never());
  }
  try {
    return { ok: true, data: await asked.data.arrayBuffer() };
  } catch {
    // Cut off half way: half a file is worse than none.
    return { ok: false, failure: { code: 'unreachable', status: 0, requestId: null } };
  }
}
