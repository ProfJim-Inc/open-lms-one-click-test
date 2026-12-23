import { readFile } from 'node:fs/promises';
import { INSTALL_KEY_BYTES, secretBox, type SecretBox } from './secret-box.js';

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * One key for every secret the install keeps: connector keys and AI provider keys. The name is
 * from when connectors were the only ones.
 */
export const INSTALL_KEY_VAR = 'CONNECTOR_SECRETS_KEY';
const PREVIOUS_KEY_VAR = 'CONNECTOR_SECRETS_PREVIOUS_KEY';
const BASE64 = /^[A-Za-z0-9+/]{43}=$/;

// Every message is fixed and has no cause attached, so none can hold part of a key.
async function keyFrom(env: Env, setting: string): Promise<Buffer | undefined> {
  const fileSetting = `${setting}_FILE`;
  const inline = env[setting]?.trim();
  const file = env[fileSetting]?.trim();
  if (inline && file) {
    throw new Error(`Set ${setting} or ${fileSetting}, not both`);
  }
  const text = file
    ? await readFile(file, 'utf8').catch(() => {
        throw new Error(`${fileSetting} names a file that cannot be read`);
      })
    : inline;
  if (!text) {
    return undefined;
  }
  if (!BASE64.test(text.trim())) {
    throw new Error(`${file ? fileSetting : setting} is not ${INSTALL_KEY_BYTES} bytes in base64`);
  }
  return Buffer.from(text.trim(), 'base64');
}

/** What seals this install's secrets; undefined when no key is set. Throws when one is not usable. */
export async function loadSecretBox(env: Env): Promise<SecretBox | undefined> {
  const current = await keyFrom(env, INSTALL_KEY_VAR);
  return current && secretBox(current, await keyFrom(env, PREVIOUS_KEY_VAR));
}
