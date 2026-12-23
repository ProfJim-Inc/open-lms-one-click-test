import {
  accessWith,
  finishSignIn,
  revokeToken,
  signInUrl,
  type Access,
  type OAuthSettings,
} from './oauth.js';
import { fromOpenOnes } from './open-ones.js';
import { type ReadOptions } from './read-json.js';
import {
  ConnectorError,
  type ConnectorFailure,
  type PersonalProvider,
  type SourceRecord,
} from './types.js';

const CALL_MS = 60_000;
const ATTEMPTS = 3;
const SERVER_ERROR = 500;

/** What is used of a provider's package in the open-source Corsair catalog. */
export interface CatalogPackage {
  oauthConfig?: { authUrl: string; tokenUrl: string; authParams?: Record<string, string> };
  endpoints?: unknown;
  endpointMeta?: Readonly<Record<string, { riskLevel: string } | undefined>>;
}

/** Calls one of the package's read endpoints, such as `files.list`. The answer is not checked. */
export type Read = (endpoint: string, input: Record<string, unknown>) => Promise<unknown>;

/** One provider: where to sign in, and what to read there. */
export interface CatalogSource {
  id: string;
  name: string;
  package: CatalogPackage;
  /** The narrowest scopes that work. The package's own ones are never used: they can write. */
  oauth: Omit<OAuthSettings, 'authorizeUrl' | 'tokenUrl'>;
  /** For a provider where one sign-in opens several accounts: how to read each of them. */
  accounts?(access: Access, options: Pick<ReadOptions, 'signal' | 'attempts'>): Promise<Access[]>;
  records(read: Read, access: Access): AsyncIterable<Omit<SourceRecord, 'allowedPrincipals'>>;
}

type Endpoint = (context: object, input: object) => Promise<unknown>;

function endpointOf({ endpoints, endpointMeta }: CatalogPackage, path: string): Endpoint {
  if (endpointMeta?.[path]?.riskLevel !== 'read') {
    throw new Error(`${path} is not a read endpoint`);
  }
  const found = path
    .split('.')
    .reduce<unknown>((group, key) => (group as Record<string, unknown>)[key], endpoints);
  return found as Endpoint;
}

interface PackageError {
  status?: unknown;
  body?: unknown;
  code?: unknown;
  message?: unknown;
}
// Some packages drop the status. They keep the provider's own word for it, or start with its name.
const STATUS_OF: ReadonlyMap<unknown, number> = new Map([
  ['unauthorized', 401],
  ['Unauthorized', 401],
  ['restricted_resource', 403],
  ['Forbidden', 403],
]);
const statusOf = ({ status, code, message }: PackageError) =>
  status ?? STATUS_OF.get(code) ?? STATUS_OF.get(/^\w+/.exec(String(message))?.[0]);

// Some providers answer 403 when too much was asked of them, which passes by itself.
const isLimit = ({ body, message }: PackageError) =>
  /rate.?limit|limit.?exceeded/i.test(JSON.stringify([body, message]));

function failureOf(err: unknown): ConnectorFailure {
  const said = (err ?? {}) as PackageError;
  const status = statusOf(said);
  if (status === 401) {
    return 'key_refused';
  }
  return status === 403 && !isLimit(said) ? 'missing_access' : 'unavailable';
}

// A package waits by itself when it is told to slow down, but not after a server error.
const isPassing = (err: unknown) =>
  Number((err as { status?: unknown } | null)?.status) >= SERVER_ERROR;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const abortOf = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new ConnectorError('unavailable')), {
      once: true,
    });
  });

// The endpoint gets a context with no database, so the package can keep nothing of what it reads.
function readerOf(
  source: CatalogSource,
  { token, instanceUrl }: Access,
  signal: AbortSignal,
  attempts = ATTEMPTS,
): Read {
  const context = {
    key: token,
    authType: 'oauth_2',
    options: { instanceUrl },
    keys: { get_cloud_url: () => Promise.resolve(instanceUrl) },
    db: {},
    database: undefined,
    $getAccountId: () => Promise.resolve(''),
  };
  return async (path, input) => {
    const endpoint = endpointOf(source.package, path);
    const limit = AbortSignal.any([signal, AbortSignal.timeout(CALL_MS)]);
    if (limit.aborted) {
      throw new ConnectorError('unavailable');
    }
    const stopped = abortOf(limit);
    // Nobody may be waiting for it when it is told to stop.
    stopped.catch(() => {});
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await Promise.race([endpoint(context, input), stopped]);
      } catch (err) {
        if (attempt >= attempts || !isPassing(err)) {
          // The package's own error holds the provider's answer, so it goes no further.
          throw new ConnectorError(failureOf(err));
        }
      }
      await Promise.race([pause(attempt * 1000), stopped]);
    }
  };
}

/** Makes the first read only: a sign-in cannot wait for everything a person has. */
async function tryOne(source: CatalogSource, access: Access, read: Read): Promise<void> {
  let asked = 0;
  const once: Read = (path, input) => {
    asked += 1;
    return asked === 1 ? read(path, input) : Promise.reject(new ConnectorError('unavailable'));
  };
  try {
    await source.records(once, access)[Symbol.asyncIterator]().next();
  } catch (err) {
    // Asking for a second page means that the first one was fine.
    if (asked < 2) {
      throw err;
    }
  }
}

/** A provider people sign in to themselves, read through its package in the catalog. */
export function catalogProvider(source: CatalogSource): PersonalProvider {
  const { oauthConfig } = source.package;
  if (!oauthConfig) {
    throw new Error(`${source.id} has no sign-in`);
  }
  const settings: OAuthSettings = {
    ...source.oauth,
    authorizeUrl: oauthConfig.authUrl,
    tokenUrl: oauthConfig.tokenUrl,
    extra: { ...oauthConfig.authParams, ...source.oauth.extra },
  };
  const accountsOf = (access: Access, options: Pick<ReadOptions, 'signal' | 'attempts'>) =>
    source.accounts?.(access, options) ?? Promise.resolve([access]);
  return {
    id: source.id,
    name: source.name,
    signInUrl: (ask) => signInUrl(settings, ask),
    finish: (app, answer, signal) => finishSignIn(settings, app, answer, signal),
    open: (app, token, renewed) => ({
      check: async (signal) => {
        const access = await accessWith(settings, app, token, { signal, renewed });
        // Someone is waiting for this one, so it is asked once.
        const accounts = await accountsOf(access, { signal, attempts: 1 });
        const tried = fromOpenOnes(accounts, async function* (account) {
          yield await tryOne(source, account, readerOf(source, account, signal, 1));
        });
        await tried.next();
      },
      records: async function* (signal): AsyncIterable<SourceRecord> {
        const access = await accessWith(settings, app, token, { signal, renewed });
        const found = fromOpenOnes(await accountsOf(access, { signal }), (account) =>
          source.records(readerOf(source, account, signal), account),
        );
        for await (const record of found) {
          yield { ...record, allowedPrincipals: [] };
        }
      },
    }),
    revoke: (token, signal) => revokeToken(settings, token, signal),
  };
}
