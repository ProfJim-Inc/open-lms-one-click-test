import { calculateJwkThumbprint } from 'jose';
import { webAddress } from '../../config.js';
import {
  LAUNCH_ALG,
  launchKeySet,
  previousLaunchKeys,
  PublicLaunchKey,
  type LaunchKeySet,
} from './launch-public-keys.js';
import { KEY_VAR, readSigningKey, type SigningKey } from './launch-signing-key.js';

export { LAUNCH_ALG, LaunchKeySet, PublicLaunchKey } from './launch-public-keys.js';

type Env = Readonly<Record<string, string | undefined>>;

const ISSUER_VAR = 'LMS_PUBLIC_URL';
/** Hosts where plain http stays on the machine: `LMS_PUBLIC_URL` may be http on these only. */
export const THIS_MACHINE: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/** What signs launch packets, and what verifiers fetch to check them. */
export interface LaunchKey {
  keyId: string;
  /** `LMS_PUBLIC_URL` without a trailing slash: the `iss` of every packet. */
  issuer: string;
  privateKey: CryptoKey;
  publicKeys: LaunchKeySet;
}

// The issuer is joined with /.well-known/jwks.json by verifiers, so it must be a plain base, and
// one they can fetch the keys from without anyone on the way swapping them.
function issuerOf(env: Env): string {
  const value = env[ISSUER_VAR]?.trim();
  if (!value) {
    throw new Error(`${ISSUER_VAR} is needed to sign launches: set it with ${KEY_VAR}`);
  }
  const url = webAddress(ISSUER_VAR, value);
  if (url.search || url.hash) {
    throw new Error(`${ISSUER_VAR} must not hold a query or fragment`);
  }
  if (url.protocol !== 'https:' && !THIS_MACHINE.has(url.hostname)) {
    throw new Error(
      `${ISSUER_VAR} must be an https address to sign launches, unless it is localhost`,
    );
  }
  return value.replace(/\/+$/, '');
}

// A configured id on its own could stay the same while the key behind it changes, and verifiers
// would go on trusting the key they cached under it. With the thumbprint, a new key always has a
// new id, so they refetch the key set.
async function keyIdOf(key: SigningKey, configured: string | undefined): Promise<string> {
  const thumbprint = await calculateJwkThumbprint(key.publicJwk);
  return configured ? `${configured}.${thumbprint}` : thumbprint;
}

/**
 * The launch signing key from `CONTEXT_LAUNCH_SIGNING_KEY` (or its `_FILE`), or undefined when it
 * is unset, which turns signing off. Errors name the setting that is wrong and never hold its
 * value.
 */
export async function loadLaunchKey(env: Env): Promise<LaunchKey | undefined> {
  const signing = await readSigningKey(env);
  if (!signing) {
    return undefined;
  }
  const issuer = issuerOf(env);
  const keyId = await keyIdOf(signing, env.CONTEXT_LAUNCH_KEY_ID?.trim());
  const current = PublicLaunchKey.parse({
    ...signing.publicJwk,
    kid: keyId,
    alg: LAUNCH_ALG,
    use: 'sig',
  });
  const publicKeys = launchKeySet(current, await previousLaunchKeys(env));
  return { keyId, issuer, privateKey: signing.privateKey, publicKeys };
}

export interface LaunchSigning {
  key?: LaunchKey;
  /** A key is set but cannot be used, so launches go unsigned until the setting is fixed. */
  broken: boolean;
}

/**
 * Loads the key at start-up. A bad key leaves launches unsigned rather than the whole API down:
 * it is reported once, in a line that names the setting, and as `broken` for /ready to show.
 */
export async function startLaunchSigning(
  env: Env,
  logError: (line: string) => void,
): Promise<LaunchSigning> {
  try {
    return { key: await loadLaunchKey(env), broken: false };
  } catch (err) {
    logError(`${(err as Error).message}. Coach and roleplay launches are not signed until then.`);
    return { broken: true };
  }
}
