import 'server-only';
import { ContextPolicyResponse, type ContextField } from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const policyOf = (itemId: string): string =>
  `/admin/items/${encodeURIComponent(itemId)}/context-policy`;

/** What one coach or roleplay may read about a learner. Nothing until someone allows it. */
export const fetchContextPolicy = (
  itemId: string,
  session?: ApiSession,
): Promise<ApiResult<ContextPolicyResponse>> =>
  callAdminApi({ path: policyOf(itemId), shape: ContextPolicyResponse }, session);

/** Replaces the whole list of what it may read. */
export const saveContextPolicy = (
  itemId: string,
  allowedFields: ContextField[],
  session?: ApiSession,
): Promise<ApiResult<ContextPolicyResponse>> =>
  callAdminApi(
    {
      method: 'PUT',
      path: policyOf(itemId),
      body: { allowedFields },
      shape: ContextPolicyResponse,
    },
    session,
  );
