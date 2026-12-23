import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { type SealedKey } from '@open-lms/db';

const CIPHER = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
export const INSTALL_KEY_BYTES = 32;

/** What a secret belongs to. Sealed text copied to anything else does not open. */
export interface SecretOwner {
  organisationId: string;
  provider: string;
  /** What the secret is for: a connector unless it says otherwise. */
  secretFor?: 'ai-provider';
  /** The one address it may be sent to, so that changing the address in the database is no use. */
  sentTo?: string;
}

export interface SecretBox {
  seal(secret: string, owner: SecretOwner): SealedKey;
  /** Undefined when no key of this install opens it, or it was changed or moved. */
  open(sealed: SealedKey, owner: SecretOwner): string | undefined;
  /** Sealed with the previous key, so it should be sealed again. */
  isOld(sealed: Pick<SealedKey, 'sealedWith'>): boolean;
  /** Sealed with a key this install still has. */
  knows(sealed: Pick<SealedKey, 'sealedWith'>): boolean;
}

// Names a key without giving it away: 64 bits of a digest of 256 random bits.
const idOf = (key: Buffer): string =>
  createHash('sha256').update('connector-key-id:').update(key).digest('hex').slice(0, 16);

const boundTo = ({ organisationId, provider, secretFor, sentTo }: SecretOwner): Buffer => {
  const use = `${secretFor ?? 'connector'}-key`;
  const address = sentTo === undefined ? [] : [sentTo];
  return Buffer.from(JSON.stringify([use, organisationId.toLowerCase(), provider, ...address]));
};

function decrypt(key: Buffer, sealedKey: string, owner: SecretOwner): string | undefined {
  const bytes = Buffer.from(sealedKey, 'base64url');
  try {
    const iv = bytes.subarray(0, IV_BYTES);
    const decipher = createDecipheriv(CIPHER, key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(boundTo(owner));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const text = decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES));
    return Buffer.concat([text, decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

/** Seals with `current`. `previous` only opens what it sealed, while the install changes keys. */
export function secretBox(current: Buffer, previous?: Buffer): SecretBox {
  const currentId = idOf(current);
  const keys = new Map([[currentId, current]]);
  if (previous) {
    keys.set(idOf(previous), previous);
  }
  return {
    seal: (secret, owner) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(CIPHER, current, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(boundTo(owner));
      const text = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
      const sealedKey = Buffer.concat([iv, cipher.getAuthTag(), text]).toString('base64url');
      return { sealedKey, sealedWith: currentId };
    },
    open: ({ sealedKey, sealedWith }, owner) => {
      const key = keys.get(sealedWith);
      return key && decrypt(key, sealedKey, owner);
    },
    isOld: ({ sealedWith }) => sealedWith !== currentId,
    knows: ({ sealedWith }) => keys.has(sealedWith),
  };
}
