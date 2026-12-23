/** Where each provider's own code calls, and the prefix of a path at the stand-in. */
const PROVIDERS = {
  google: {
    token: 'https://oauth2.googleapis.com/token',
    revoke: 'https://oauth2.googleapis.com/revoke',
    api: 'https://www.googleapis.com',
  },
  microsoft: {
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    revoke: undefined,
    api: 'https://graph.microsoft.com',
  },
  salesforce: {
    token: 'https://login.salesforce.com/services/oauth2/token',
    revoke: 'https://login.salesforce.com/services/oauth2/revoke',
    api: 'https://acme.my.salesforce.com',
  },
  hubspot: {
    token: 'https://api.hubspot.com/oauth/2026-09/token',
    revoke: 'https://api.hubapi.com/oauth/2026-09/token/revoke',
    api: 'https://api.hubapi.com',
  },
  jira: {
    token: 'https://auth.atlassian.com/oauth/token',
    revoke: undefined,
    api: 'https://api.atlassian.com',
    asks: 'json',
  },
  notion: {
    token: 'https://api.notion.com/v1/oauth/token',
    revoke: undefined,
    api: 'https://api.notion.com',
    asks: 'basic',
  },
  github: {
    token: 'https://github.com/login/oauth/access_token',
    revoke: undefined,
    api: 'https://api.github.com',
  },
  linear: {
    token: 'https://api.linear.app/oauth/token',
    revoke: 'https://api.linear.app/oauth/revoke',
    api: 'https://api.linear.app',
  },
} as const;
export type FakeProvider = keyof typeof PROVIDERS;

/** How a token address wants to be asked: a form, JSON, or JSON with the app in a header. */
export type Asks = 'form' | 'json' | 'basic';
export const asksOf = (provider: FakeProvider): Asks => {
  const known = PROVIDERS[provider];
  return 'asks' in known ? known.asks : 'form';
};

/** Sends a provider's addresses to the stand-in until the returned function is called. */
export function reroute(provider: FakeProvider, here: string): () => void {
  const { token, revoke, api } = PROVIDERS[provider];
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const asked = input instanceof Request ? input.url : String(input);
    const signIn = new Map([
      [token, 'token'],
      [revoke, 'revoke'],
      [`${token}/introspect`, 'introspect'],
    ] as [string, string][]).get(asked);
    if (signIn) {
      return real(`${here}/${signIn}`, init);
    }
    return asked.startsWith(`${api}/`) ? real(asked.replace(api, here), init) : real(input, init);
  };
  return () => {
    globalThis.fetch = real;
  };
}
