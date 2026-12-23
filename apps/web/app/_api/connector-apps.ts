import 'server-only';
import { ConnectorAppList, type ConnectorAppBody } from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const APPS = '/admin/connector-apps';
const one = (provider: string): string => `${APPS}/${encodeURIComponent(provider)}`;

/** Every provider people could connect, and whether an admin has turned it on. */
export const fetchConnectorApps = (session?: ApiSession): Promise<ApiResult<ConnectorAppList>> =>
  callAdminApi({ path: APPS, shape: ConnectorAppList }, session);

// Sent along so that a page someone left open cannot undo what another admin did since.
const seen = (savedAt: string | null) => ({ savedAt: savedAt ?? 'none' });

/** Saves the company's app at a provider, which is what lets people connect there. */
export const saveConnectorApp = (
  provider: string,
  savedAt: string | null,
  body: ConnectorAppBody,
  session?: ApiSession,
): Promise<ApiResult<null>> =>
  callAdminApi(
    { method: 'PUT', path: one(provider), query: seen(savedAt), body, shape: z.null() },
    session,
  );

/** Removes the app. The API disconnects everyone who used it and deletes what was read. */
export const removeConnectorApp = (
  provider: string,
  savedAt: string | null,
  session?: ApiSession,
): Promise<ApiResult<null>> =>
  callAdminApi(
    { method: 'DELETE', path: one(provider), query: seen(savedAt), shape: z.null() },
    session,
  );
