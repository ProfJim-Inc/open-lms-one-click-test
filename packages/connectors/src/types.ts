/**
 * A connector reads documents from one company system (SharePoint, Drive, Confluence, ...)
 * from inside the customer's network. Every document carries the people and groups allowed
 * to read it at the source, so search and the coach only show it to those people.
 */
export interface SourceDocument {
  id: string;
  source: string;
  title: string;
  content: string;
  /** User and group ids allowed to read this document at the source. */
  allowedPrincipals: string[];
  updatedAt: Date;
}

export interface Connector {
  readonly name: string;
  /** Yields documents changed since `since` (all documents when omitted). */
  sync(since?: Date): AsyncIterable<SourceDocument>;
}

export const RECORD_KINDS = ['account', 'deal', 'doc', 'ticket', 'meeting'] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/** What the LMS keeps of a record: its title, its link and who may read it. Never its content. */
export interface SourceRecord extends Pick<SourceDocument, 'id' | 'title' | 'allowedPrincipals'> {
  kind: RecordKind;
  /** Left out when the source does not say where the record opens. */
  url?: string;
}

/** A read-only connection to one provider, holding the key it was opened with. */
export interface RecordConnector {
  /** A small real read of everything `records` needs. Throws `ConnectorError` when one fails. */
  check(signal: AbortSignal): Promise<void>;
  /** Every record someone may read. It throws rather than end early, so a full run is complete. */
  records(signal: AbortSignal): AsyncIterable<SourceRecord>;
}

/** The app a company registered at a provider, so that its people can sign in there. */
export interface ProviderApp {
  clientId: string;
  clientSecret: string;
}

/** Called when a provider replaces the lasting token, so that the new one is stored. */
export type TokenRenewed = (token: string) => Promise<void>;

/** A provider each person signs in to with their own account. */
export interface PersonalProvider {
  /** Used in addresses and stored rows: lowercase letters, digits and underscores. */
  readonly id: string;
  readonly name: string;
  /** Where the person's browser goes to sign in. `challenge` is the PKCE S256 one. */
  signInUrl(ask: { clientId: string; returnUrl: string; state: string; challenge: string }): string;
  /** Trades what the browser came back with for a lasting token, which is what gets stored. */
  finish(
    app: ProviderApp,
    answer: { code: string; verifier: string; returnUrl: string },
    signal: AbortSignal,
  ): Promise<string>;
  /** Its records name no readers: they are for the person whose token this is, and nobody else. */
  open(app: ProviderApp, token: string, renewed?: TokenRenewed): RecordConnector;
  /**
   * Tells the provider to forget the token. Throws when it did not, or has no way to. Some only
   * take that from the company's app.
   */
  revoke(token: string, signal: AbortSignal, app?: ProviderApp): Promise<void>;
}

export const CONNECTOR_FAILURES = [
  'key_refused',
  'missing_access',
  /** The provider does not accept the company's app. Only an admin can fix that. */
  'app_refused',
  'unavailable',
] as const;
export type ConnectorFailure = (typeof CONNECTOR_FAILURES)[number];

/** Its message is fixed, and it has no cause: a provider's own answer could hold record data. */
export class ConnectorError extends Error {
  constructor(readonly reason: ConnectorFailure) {
    super(`the connector failed: ${reason}`);
    this.name = 'ConnectorError';
  }
}

export function canRead(
  doc: Pick<SourceDocument, 'allowedPrincipals'>,
  principals: readonly string[],
): boolean {
  return principals.some((p) => doc.allowedPrincipals.includes(p));
}

/** How a person is named in `allowedPrincipals` when the source knows them by email. */
export const emailPrincipal = (email: string): string => `email:${email.trim().toLowerCase()}`;
