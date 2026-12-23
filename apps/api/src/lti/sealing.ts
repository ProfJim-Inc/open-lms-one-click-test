import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * A platform private key is kept in the database only sealed: AES-256-GCM under a key from the
 * install's settings, with the key's `kid` bound in, so a sealed key moved onto another row does
 * not open. The format names the sealing key by a short fingerprint, so a key sealed under the
 * previous one is opened by it after the install changes keys.
 */
const VERSION = 'v1';
const IV_BYTES = 12;
// A shorter tag is easier to forge; Node would accept one unless told the length.
const TAG_BYTES = 16;

export interface SealingKeys {
  current: Buffer;
  previous?: Buffer;
}

const fingerprintOf = (key: Buffer): string =>
  createHash('sha256').update(key).digest('base64url').slice(0, 8);

export function seal(plaintext: string, kid: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(kid));
  const sealed = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [VERSION, fingerprintOf(key), iv, sealed, cipher.getAuthTag()]
    .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
}

/** The plaintext, or undefined when no key given opens it or it was changed. */
export function unseal(sealed: string, kid: string, keys: SealingKeys): string | undefined {
  const [version, fingerprint, iv, data, tag, ...rest] = sealed.split('.');
  if (version !== VERSION || rest.length > 0 || !tag) {
    return undefined;
  }
  const key = [keys.current, keys.previous].find(
    (candidate) => candidate && fingerprintOf(candidate) === fingerprint,
  );
  if (!key) {
    return undefined;
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(kid));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return undefined;
  }
}
