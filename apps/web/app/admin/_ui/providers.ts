import { AI_PROVIDER_NAMES, CONNECTOR_NAMES } from '@open-lms/contracts';

const PROVIDERS: Readonly<Record<string, string>> = { ...AI_PROVIDER_NAMES, ...CONNECTOR_NAMES };
export const providerLabel = (provider: string): string =>
  (Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : undefined) ?? provider;
/** The line in a record's details: `Provider: OpenAI`, `Connector: HubSpot`. */
export const providerDetail = (provider: string): string =>
  `${Object.hasOwn(AI_PROVIDER_NAMES, provider) ? 'Provider' : 'Connector'}: ${providerLabel(provider)}`;
