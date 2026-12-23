import { exportJWK, generateKeyPair, importJWK, type JWK } from 'jose';
import {
  publishedPlatformKeys,
  signingPlatformKey,
  storeFirstPlatformKey,
  type Database,
  type NewPlatformKey,
  type PlatformKeyRow,
} from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { seal, unseal, type SealingKeys } from './sealing.js';

// Each process asks the database at most this often; a rotation hands over ten minutes ahead.
const CACHE_MS = 60_000;

export interface SigningKey {
  kid: string;
  privateKey: CryptoKey;
}

export interface PlatformKeyStore {
  /** The key that signs launches now. The install's first is made here, at first use. */
  signingKey(): Promise<SigningKey>;
  /** The public keys tools may meet, for `/lti/jwks`. */
  keySet(): Promise<{ keys: JWK[] }>;
  /** A new key, sealed, for a rotation to store. */
  newKey(): Promise<NewPlatformKey>;
}

export async function newPlatformKey(keys: SealingKeys): Promise<NewPlatformKey> {
  const kid = crypto.randomUUID();
  const pair = await generateKeyPair(lti.ID_TOKEN_ALGORITHM, {
    modulusLength: 2048,
    extractable: true,
  });
  const publicJwk = { ...(await exportJWK(pair.publicKey)), kid, alg: 'RS256', use: 'sig' };
  const privateJwk = JSON.stringify(await exportJWK(pair.privateKey));
  return {
    kid,
    publicJwk: publicJwk as unknown as Record<string, string>,
    sealedPrivateKey: seal(privateJwk, kid, keys.current),
  };
}

async function openKey(row: PlatformKeyRow, keys: SealingKeys): Promise<SigningKey> {
  const privateJwk = unseal(row.sealedPrivateKey, row.kid, keys);
  if (!privateJwk) {
    throw new Error(`platform key ${row.kid} does not open with LTI_KEY_ENCRYPTION_KEY`);
  }
  const privateKey = await importJWK(JSON.parse(privateJwk) as JWK, lti.ID_TOKEN_ALGORITHM);
  return { kid: row.kid, privateKey: privateKey as CryptoKey };
}

export function platformKeyStore(
  db: () => Database,
  keys: SealingKeys,
  now: () => number = Date.now,
): PlatformKeyStore {
  let cached: { key: SigningKey; until: number } | undefined;
  const signingKey = async (): Promise<SigningKey> => {
    if (!cached || cached.until <= now()) {
      const row =
        (await signingPlatformKey(db())) ??
        (await storeFirstPlatformKey(db(), await newPlatformKey(keys)));
      cached = { key: await openKey(row, keys), until: now() + CACHE_MS };
    }
    return cached.key;
  };
  return {
    signingKey,
    async keySet() {
      let rows = await publishedPlatformKeys(db());
      if (rows.length === 0) {
        await signingKey();
        rows = await publishedPlatformKeys(db());
      }
      return { keys: rows.map((row) => row.publicJwk as JWK) };
    },
    newKey: () => newPlatformKey(keys),
  };
}
