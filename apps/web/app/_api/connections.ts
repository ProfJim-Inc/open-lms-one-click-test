import 'server-only';
import {
  ConnectorList,
  ConnectorSignIn,
  FinishedSignIn,
  FinishSignInBody,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callApi, type ApiCallContext, type ApiResult } from './call';

const Provider = z.string().regex(/^[a-z0-9_]{1,64}$/);
const NOT_FOUND = 404;

const refused = <T>(code: 'not_found' | 'validation_failed', status: number): ApiResult<T> => ({
  ok: false,
  failure: { code, status, requestId: null },
});

// The name goes into the address of the call, so anything else never gets that far.
const pathOf = (provider: string): string | null =>
  Provider.safeParse(provider).success ? `/me/connectors/${provider}` : null;

/** The accounts the person can connect. None when this install has connectors turned off. */
export async function listMyConnections(
  context?: ApiCallContext,
): Promise<ApiResult<ConnectorList>> {
  const result = await callApi(
    { method: 'GET', path: '/me/connectors', shape: ConnectorList },
    context,
  );
  return !result.ok && result.failure.status === NOT_FOUND
    ? { ok: true, data: { items: [] } }
    : result;
}

/** Where to send the browser so that the person can sign in at the provider. */
export async function startConnection(
  provider: string,
  context?: ApiCallContext,
): Promise<ApiResult<ConnectorSignIn>> {
  const path = pathOf(provider);
  return path === null
    ? refused('not_found', NOT_FOUND)
    : callApi({ method: 'POST', path: `${path}/sign-in`, shape: ConnectorSignIn }, context);
}

/** Hands over what the provider added to the return address. */
export async function finishConnection(
  answer: unknown,
  context?: ApiCallContext,
): Promise<ApiResult<FinishedSignIn>> {
  const body = FinishSignInBody.safeParse(answer);
  if (!body.success) {
    return refused('validation_failed', 400);
  }
  return callApi(
    { method: 'POST', path: '/me/connectors/finish', body: body.data, shape: FinishedSignIn },
    context,
  );
}

/** Disconnects the person's own account and deletes what was read from it. */
export async function removeConnection(
  provider: string,
  context?: ApiCallContext,
): Promise<ApiResult<null>> {
  const path = pathOf(provider);
  return path === null
    ? refused('not_found', NOT_FOUND)
    : callApi({ method: 'DELETE', path, shape: z.null() }, context);
}
