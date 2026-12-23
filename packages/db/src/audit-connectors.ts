interface OfProvider {
  provider: string;
}

/** The connector records. Each keeps the provider's name and nothing about the account. */
export interface ConnectorDetails {
  'connector.connected': OfProvider;
  'connector.disconnected': OfProvider;
  'connector.own_connected': OfProvider;
  'connector.own_disconnected': OfProvider;
  'connector_app.saved': OfProvider;
  'connector_app.removed': OfProvider;
}

type ConnectorAction = keyof ConnectorDetails;

const PROVIDER_NAME = /^[a-z][a-z0-9_]{0,63}$/;

const provider = (given: OfProvider): OfProvider => {
  if (typeof given.provider !== 'string' || !PROVIDER_NAME.test(given.provider)) {
    throw new Error('audit: a provider is recorded by its name only');
  }
  return { provider: given.provider };
};

export const CONNECTOR_DETAILS: Record<ConnectorAction, typeof provider> = {
  'connector.connected': provider,
  'connector.disconnected': provider,
  'connector.own_connected': provider,
  'connector.own_disconnected': provider,
  'connector_app.saved': provider,
  'connector_app.removed': provider,
};

export const CONNECTOR_TARGETS: Record<ConnectorAction, string> = {
  'connector.connected': 'connector',
  'connector.disconnected': 'connector',
  'connector.own_connected': 'connector',
  'connector.own_disconnected': 'connector',
  'connector_app.saved': 'connector_app',
  'connector_app.removed': 'connector_app',
};
