import 'server-only';
import { fetchAiProviders } from '../../../../../_api/ai-provider';
import type { AiProviderView } from './ProviderSection';

/** The providers and which one is in use, or null when they could not be read. */
export async function loadAiProviders(): Promise<AiProviderView> {
  const settings = await fetchAiProviders();
  return settings.ok ? settings.data : null;
}
