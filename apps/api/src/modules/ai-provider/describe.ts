import {
  AI_PROVIDERS,
  type AiProviderId,
  type AiProviderSettings,
  type AiProviderState,
} from '@open-lms/contracts';
import { listAiProviders, type AiProviderSummary, type Database } from '@open-lms/db';
import { type SecretBox } from '../secrets/secret-box.js';
import { TEXT_PROVIDERS } from './providers.js';
import { type AiProviders } from './settings.js';

function stateOf(
  provider: AiProviderId,
  saved: AiProviderSummary | undefined,
  box: SecretBox | undefined,
): AiProviderState {
  if (!saved) {
    const { defaultModel } = TEXT_PROVIDERS[provider];
    return { provider, model: defaultModel, endpoint: null, key: null };
  }
  const { model, endpoint, lastFour, changedAt } = saved;
  const key = {
    lastFour,
    changedAt: changedAt.toISOString(),
    changedBy: saved.changedByName ?? saved.changedByEmail,
    unreadable: box !== undefined && !box.knows(saved),
  };
  return { provider, model, endpoint, key };
}

/** What an admin is told about every provider. It says that a key is saved, never the key. */
export async function settingsOf(
  db: Database,
  { status, box }: AiProviders,
  organisationId: string,
): Promise<AiProviderSettings> {
  const saved = await listAiProviders(db, organisationId);
  return {
    status,
    inUse: saved.find((row) => row.inUse)?.provider ?? null,
    providers: AI_PROVIDERS.map((provider) =>
      stateOf(
        provider,
        saved.find((row) => row.provider === provider),
        box,
      ),
    ),
  };
}
