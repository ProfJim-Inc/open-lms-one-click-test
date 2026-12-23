import 'server-only';
import {
  LtiTool,
  LtiToolCheck,
  LtiToolChoices,
  LtiToolList,
  type LtiToolChange,
  type LtiToolInput,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, reasonOf, type ApiResult, type ApiSession } from './admin-call';
import { callApi, type ApiCall } from './call';

const TOOLS = '/admin/lti/tools';
const one = (id: string): string => `${TOOLS}/${encodeURIComponent(id)}`;

type Told<T, Kind extends string> = ApiResult<T> | { ok: false; kind: Kind };

/** One call whose answer has a code of its own to tell apart. */
async function telling<T, Kind extends string>(
  call: ApiCall<T>,
  code: string,
  kind: Kind,
  session?: ApiSession,
): Promise<Told<T, Kind>> {
  const answer = await callApi(call, session);
  if (answer.ok) {
    return answer;
  }
  return answer.failure.code === code
    ? { ok: false, kind }
    : { ok: false, ...reasonOf(answer.failure, call.method) };
}

/** Every outside tool by name. `off`: this server is not set up for outside tools. */
export const fetchLtiTools = (session?: ApiSession): Promise<Told<LtiToolList, 'off'>> =>
  telling({ method: 'GET', path: TOOLS, shape: LtiToolList }, 'lti_unavailable', 'off', session);

/** The tools a course author can choose from: only their names. */
export const fetchToolChoices = (session?: ApiSession): Promise<ApiResult<LtiToolChoices>> =>
  callAdminApi({ method: 'GET', path: '/lti-tools', shape: LtiToolChoices }, session);

export const createLtiTool = (
  body: LtiToolInput,
  session?: ApiSession,
): Promise<ApiResult<LtiTool>> =>
  callAdminApi({ method: 'POST', path: TOOLS, body, shape: LtiTool }, session);

export const changeLtiTool = (
  id: string,
  body: LtiToolChange,
  session?: ApiSession,
): Promise<ApiResult<LtiTool>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body, shape: LtiTool }, session);

// The API answers a removal with no body, which reads as null.
export const removeLtiTool = (id: string, session?: ApiSession): Promise<ApiResult<null>> =>
  callAdminApi({ method: 'DELETE', path: one(id), shape: z.null() }, session);

/** Has the API call the tool's addresses. `too_many`: it did so too often in the last minute. */
export const testLtiTool = (
  id: string,
  session?: ApiSession,
): Promise<Told<LtiToolCheck, 'too_many'>> =>
  telling(
    { method: 'POST', path: `${one(id)}/test`, shape: LtiToolCheck },
    'too_many_requests',
    'too_many',
    session,
  );
