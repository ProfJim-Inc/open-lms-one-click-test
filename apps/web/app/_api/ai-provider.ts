import 'server-only';
import {
  AiCheckResult,
  AiProviderSettings,
  type AiProviderBody,
  type AiProviderId,
} from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const PATH = '/admin/ai-provider';
const shape = AiProviderSettings;
type Settings = Promise<ApiResult<AiProviderSettings>>;

/** The four providers, which one is in use, and which have a key. Never a key. */
export const fetchAiProviders = (session?: ApiSession): Settings =>
  callAdminApi({ path: PATH, shape }, session);

export const saveAiProvider = (
  provider: AiProviderId,
  body: AiProviderBody,
  session?: ApiSession,
): Settings => callAdminApi({ method: 'PUT', path: `${PATH}/${provider}`, body, shape }, session);

export const removeAiProvider = (provider: AiProviderId, session?: ApiSession): Settings =>
  callAdminApi({ method: 'DELETE', path: `${PATH}/${provider}`, shape }, session);

export const chooseAiProvider = (provider: AiProviderId, session?: ApiSession): Settings =>
  callAdminApi({ method: 'POST', path: `${PATH}/${provider}/use`, shape }, session);

/** Has the API ask the provider for a word or two with this key and model. Saves nothing. */
export const checkAiProvider = (
  provider: AiProviderId,
  body: AiProviderBody,
  session?: ApiSession,
): Promise<ApiResult<AiCheckResult>> =>
  callAdminApi(
    { method: 'POST', path: `${PATH}/${provider}/check`, body, shape: AiCheckResult },
    session,
  );
