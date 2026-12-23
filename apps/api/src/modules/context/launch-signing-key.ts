import { readFile } from 'node:fs/promises';
import { exportJWK, importJWK, importPKCS8, type JWK } from 'jose';
import { LAUNCH_ALG } from './launch-public-keys.js';

type Env = Readonly<Record<string, string | undefined>>;

export const KEY_VAR = 'CONTEXT_LAUNCH_SIGNING_KEY';
const KEY_FILE_VAR = `${KEY_VAR}_FILE`;

interface KeyText {
  /** The setting the text came from, for a message that names it. */
  setting: string;
  text: string;
}

export interface SigningKey {
  /** Not extractable: once loaded, the private half cannot be read back out of the process. */
  privateKey: CryptoKey;
  /** The public half, with no key id yet. */
  publicJwk: Pick<JWK, 'kty' | 'crv' | 'x' | 'y'>;
}

async function keyText(env: Env): Promise<KeyText | undefined> {
  const inline = env[KEY_VAR]?.trim();
  const file = env[KEY_FILE_VAR]?.trim();
  if (inline && file) {
    throw new Error(`Set ${KEY_VAR} or ${KEY_FILE_VAR}, not both`);
  }
  if (!file) {
    return inline ? { setting: KEY_VAR, text: inline } : undefined;
  }
  // Fixed, and with no cause attached, like every message here: the setting is enough to act on.
  const text = await readFile(file, 'utf8').catch(() => {
    throw new Error(`${KEY_FILE_VAR} names a file that cannot be read`);
  });
  return { setting: KEY_FILE_VAR, text: text.trim() };
}

async function importKey(text: string, extractable: boolean): Promise<CryptoKey | Uint8Array> {
  if (text.startsWith('{')) {
    return importJWK(JSON.parse(text) as JWK, LAUNCH_ALG, { extractable });
  }
  return importPKCS8(text, LAUNCH_ALG, { extractable });
}

async function privateKeyOf(source: KeyText, extractable: boolean): Promise<CryptoKey> {
  const key = await importKey(source.text, extractable).catch(() => undefined);
  if (!(key instanceof CryptoKey) || key.type !== 'private') {
    // Fixed, and with no cause attached: jose's own errors can quote the key it was given.
    throw new Error(`${source.setting} is not an ES256 (P-256) private key, as PKCS#8 PEM or JWK`);
  }
  return key;
}

/**
 * The launch signing key from `CONTEXT_LAUNCH_SIGNING_KEY`, or from the file that
 * `CONTEXT_LAUNCH_SIGNING_KEY_FILE` names, or undefined when neither is set.
 */
export async function readSigningKey(env: Env): Promise<SigningKey | undefined> {
  const source = await keyText(env);
  if (!source) {
    return undefined;
  }
  // The public half can only be derived from a key that may be exported, so the text is imported
  // twice: once to read the public fields, then as the key that signs and cannot be read back.
  const { kty, crv, x, y } = await exportJWK(await privateKeyOf(source, true));
  return { privateKey: await privateKeyOf(source, false), publicJwk: { kty, crv, x, y } };
}
