import { azureEndpointOf, type AiProviderBody, type AiProviderId } from '@open-lms/contracts';
import { ApiError } from '../../errors.js';
import { type SecretBox } from '../secrets/secret-box.js';
import { type AiProviders } from './settings.js';

const invalid = (field: string, message: string) =>
  new ApiError('validation_failed', message, [{ path: `body.${field}`, message }]);
export const keyNeeded = () => invalid('key', 'Give the key');

/** What seals and opens the keys, on an install that may use them. */
export function boxOf({ status, box }: AiProviders): SecretBox {
  if (status !== 'ready' || !box) {
    throw new ApiError('conflict', 'This install is not set up to use an AI provider');
  }
  return box;
}

/** Where the provider is called: the Azure resource, or null for a fixed address. */
export function endpointFor(provider: AiProviderId, { endpoint }: AiProviderBody): string | null {
  if (provider !== 'azure_openai') {
    if (endpoint !== undefined) {
      throw invalid('endpoint', 'Only Azure OpenAI has an address of its own');
    }
    return null;
  }
  const address = azureEndpointOf(endpoint ?? '');
  if (!address) {
    throw invalid('endpoint', 'Give the address of the Azure OpenAI resource');
  }
  return address;
}
